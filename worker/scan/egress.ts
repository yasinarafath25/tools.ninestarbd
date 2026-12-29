import { lookup } from "node:dns/promises";
import { createServer, request as httpRequest, type Server } from "node:http";
import { connect, type Socket } from "node:net";
import { checkUrl, isPublicIp } from "@/lib/security/url-policy";
import { fixtureMap, isFixtureHost } from "@/lib/security/fixtures";

export class EgressError extends Error { constructor(readonly code: string) { super(code); } }
export interface Target { ip: string; port: number; family: 4 | 6 }
export interface Egress {
  allowHost(host: string): boolean;
  /** Resolves a host and returns the one address that must be used for the connection. */
  resolve(host: string, port: number): Promise<Target>;
}
type Lookup = (host: string) => Promise<{ address: string; family: number }[]>;
const systemLookup: Lookup = (h) => lookup(h, { all: true, verbatim: true });

/** Strict policy. One private answer among several rejects the host, which defeats mixed-answer rebinding. */
export function publicEgress(dns: Lookup = systemLookup): Egress {
  return {
    allowHost: () => false,
    async resolve(host, port) {
      if (port !== 80 && port !== 443) throw new EgressError("BLOCKED_PORT");
      if (!checkUrl(`http://${host}/`).ok) throw new EgressError("BLOCKED_HOST");
      const found = await dns(host).catch((e: { code?: string }) => { throw new EgressError(e.code === "ENOTFOUND" || e.code === "ENODATA" ? "HOST_NOT_FOUND" : "DNS_FAILED"); });
      if (!found.length) throw new EgressError("HOST_NOT_FOUND");
      if (!found.every((a) => isPublicIp(a.address))) throw new EgressError("BLOCKED_ADDRESS");
      const pick = found.find((a) => a.family === 4) ?? found[0]!;
      return { ip: pick.address, port, family: pick.family === 6 ? 6 : 4 };
    },
  };
}
/** Production policy, plus the named loopback fixtures when a local test run configured them. */
export function defaultEgress(): Egress {
  const strict = publicEgress();
  return {
    allowHost: isFixtureHost,
    async resolve(host, port) { return isFixtureHost(host) && port === 80 ? { ip: "127.0.0.1", port: fixtureMap()[host]!, family: 4 } : strict.resolve(host, port); },
  };
}

export interface ProxyLimits { maxBytes: number; maxConnections: number; idleMs: number }
export interface EgressProxy { port: number; blocked: string[]; bytes(): number; close(): Promise<void> }
/**
 * The browser's only way out. Every host is resolved here and the socket goes to the address that was checked,
 * so a name that changes its answer between check and use gains nothing.
 */
export async function startProxy(egress: Egress, limits: ProxyLimits = { maxBytes: 30_000_000, maxConnections: 32, idleMs: 20_000 }): Promise<EgressProxy> {
  const blocked: string[] = [], sockets = new Set<Socket>(); let bytes = 0;
  const track = (s: Socket) => { sockets.add(s); s.setTimeout(limits.idleMs, () => s.destroy()); s.on("error", () => s.destroy()); s.on("close", () => sockets.delete(s)); return s; };
  const refuse = (host: string, e: unknown) => { if (blocked.length < 100) blocked.push(`${host} ${e instanceof EgressError ? e.code : "FAILED"}`); };
  const count = (n: number) => { bytes += n; if (bytes > limits.maxBytes) for (const s of sockets) s.destroy(); };
  const open = (t: Target) => track(connect({ host: t.ip, port: t.port, family: t.family }));
  const server: Server = createServer((req, res) => {
    void (async () => {
      const checked = checkUrl(req.url ?? "", (h) => egress.allowHost(h));
      if (!checked.ok || checked.url.protocol !== "http:") throw new EgressError("BLOCKED_HOST");
      if (!["GET", "HEAD"].includes(req.method ?? "")) throw new EgressError("BLOCKED_METHOD"); // nothing the page does may submit data
      const { url } = checked, target = await egress.resolve(url.hostname, 80);
      const headers = { ...req.headers, host: url.host, connection: "close" };
      delete (headers as Record<string, unknown>)["proxy-connection"];
      const up = httpRequest({ createConnection: () => open(target), method: req.method, path: url.pathname + url.search, headers }, (r) => {
        r.on("data", (c: Buffer) => count(c.length)); res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res);
      });
      up.on("error", () => { if (!res.headersSent) res.writeHead(502); res.end(); });
      res.on("close", () => up.destroy()); up.end();
    })().catch((e) => { refuse(req.headers.host ?? "?", e); if (!res.headersSent) res.writeHead(403); res.end(); });
  });
  server.on("connect", (req, client: Socket, head: Buffer) => {
    track(client);
    void (async () => {
      const m = /^([^:\s]+):(\d{1,5})$/.exec(req.url ?? ""); // bracketed IPv6 literals do not match and are refused
      if (!m || Number(m[2]) !== 443) throw new EgressError("BLOCKED_PORT");
      if (!checkUrl(`https://${m[1]}/`, (h) => egress.allowHost(h)).ok) throw new EgressError("BLOCKED_HOST");
      const up = open(await egress.resolve(m[1]!, 443));
      up.once("connect", () => { client.write("HTTP/1.1 200 Connection Established\r\n\r\n"); if (head.length) up.write(head); up.pipe(client); client.pipe(up); });
      up.on("data", (c: Buffer) => count(c.length)); up.on("close", () => client.destroy()); client.on("close", () => up.destroy());
    })().catch((e) => { refuse(req.url ?? "?", e); client.end("HTTP/1.1 403 Forbidden\r\n\r\n"); });
  });
  server.on("connection", (s) => { if (sockets.size >= limits.maxConnections * 2) s.destroy(); else track(s); });
  server.on("clientError", (_e, s) => { s.destroy(); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return { port: (server.address() as { port: number }).port, blocked, bytes: () => bytes, close: () => new Promise<void>((r) => { for (const s of sockets) s.destroy(); server.close(() => r()); }) };
}
