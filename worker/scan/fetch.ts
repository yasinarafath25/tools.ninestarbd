import { type IncomingMessage, request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import type { TLSSocket } from "node:tls";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import type { Readable } from "node:stream";
import { checkUrl } from "@/lib/security/url-policy";
import { type Egress, EgressError } from "./egress";

export const USER_AGENT = "NSTAuditBot/1.0 (+https://ninestarbd.com)";
export const MAX_BODY = 2_000_000;
export const MAX_REDIRECTS = 5;
export interface Hop { url: string; status: number }
export interface Fetched {
  finalUrl: URL; status: number; headers: IncomingMessage["headers"]; body: string; bytes: number; truncated: boolean;
  redirects: Hop[]; ttfbMs: number; tls: { validTo: string; protocol: string | null } | null;
}
const TLS_CODES = /^(CERT_|ERR_TLS|DEPTH_ZERO|SELF_SIGNED|UNABLE_TO_|ERR_SSL|EPROTO)/;

interface One { status: number; headers: IncomingMessage["headers"]; body: Buffer; truncated: boolean; ttfbMs: number; tls: Fetched["tls"] }
async function once(egress: Egress, url: URL, method: "GET" | "HEAD", maxBody: number, timeoutMs: number, signal: AbortSignal): Promise<One> {
  const secure = url.protocol === "https:", target = await egress.resolve(url.hostname, secure ? 443 : 80);
  signal.throwIfAborted();
  return new Promise<One>((resolve, reject) => {
    const started = performance.now(); let settled = false;
    const done = (f: () => void) => { if (settled) return; settled = true; clearTimeout(timer); f(); };
    // `host` is the checked address; `servername` keeps certificate validation tied to the real name.
    const req = (secure ? httpsRequest : httpRequest)({
      host: target.ip, port: target.port, family: target.family, method, path: url.pathname + url.search, signal, agent: false, servername: secure ? url.hostname : undefined,
      headers: { host: url.host, "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,*/*;q=0.5", "accept-encoding": "gzip, br, deflate", connection: "close" }, maxHeaderSize: 32_768,
    }, (res) => {
      const ttfbMs = Math.round(performance.now() - started), sock = res.socket as TLSSocket;
      const cert = secure ? sock.getPeerCertificate() : null;
      const tls = cert?.valid_to ? { validTo: new Date(cert.valid_to).toISOString(), protocol: sock.getProtocol() } : null;
      const chunks: Buffer[] = []; let size = 0, truncated = false;
      const finish = () => done(() => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks), truncated, ttfbMs, tls }));
      if (maxBody === 0 || method === "HEAD") { finish(); req.destroy(); return; }
      const enc = res.headers["content-encoding"]?.toLowerCase().trim();
      const z = enc === "gzip" || enc === "x-gzip" ? createGunzip() : enc === "br" ? createBrotliDecompress() : enc === "deflate" ? createInflate() : null;
      const out: Readable = z ? res.pipe(z) : res;
      // The limit counts decompressed bytes, so a small compressed bomb stops here too.
      out.on("data", (c: Buffer) => { if (settled) return; const room = maxBody - size; if (c.length > room) { chunks.push(c.subarray(0, room)); truncated = true; finish(); req.destroy(); return; } size += c.length; chunks.push(c); });
      out.on("end", finish); out.on("error", () => done(() => reject(new EgressError("BAD_RESPONSE")))); res.on("aborted", () => done(() => reject(new EgressError("CONNECTION_RESET"))));
    });
    const timer = setTimeout(() => { done(() => reject(new EgressError("TIMEOUT"))); req.destroy(); }, timeoutMs);
    req.on("error", (e: NodeJS.ErrnoException) => done(() => reject(signal.aborted ? signal.reason : new EgressError(TLS_CODES.test(e.code ?? "") ? "TLS_INVALID" : e.code === "ECONNREFUSED" ? "CONNECTION_REFUSED" : e.code === "ECONNRESET" ? "CONNECTION_RESET" : e.code?.startsWith("HPE_") ? "BAD_RESPONSE" : "CONNECTION_FAILED"))));
    req.end();
  });
}
function charset(headers: IncomingMessage["headers"], body: Buffer) {
  const label = /charset=["']?([\w-]+)/i.exec(headers["content-type"] ?? "")?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(body.subarray(0, 2048).toString("latin1"))?.[1] ?? "utf-8";
  try { return new TextDecoder(label); } catch { return new TextDecoder(); }
}
/** GET or HEAD with every hop checked again: scheme, host, port and address. Sends no cookies. */
export async function safeFetch(egress: Egress, start: URL, o: { signal: AbortSignal; method?: "GET" | "HEAD"; maxBody?: number; timeoutMs?: number; allow?: (u: URL) => boolean }): Promise<Fetched> {
  let url = start; const redirects: Hop[] = [];
  for (;;) {
    if (o.allow && !o.allow(url)) throw new EgressError("ROBOTS_DISALLOWED");
    const r = await once(egress, url, o.method ?? "GET", o.maxBody ?? MAX_BODY, o.timeoutMs ?? 15_000, o.signal);
    const location = r.headers.location;
    if (location && [301, 302, 303, 307, 308].includes(r.status)) {
      redirects.push({ url: url.toString(), status: r.status });
      if (redirects.length > MAX_REDIRECTS) throw new EgressError("TOO_MANY_REDIRECTS");
      let next: string; try { next = new URL(location, url).toString(); } catch { throw new EgressError("UNSAFE_REDIRECT"); }
      const c = checkUrl(next, (h) => egress.allowHost(h));
      if (!c.ok) throw new EgressError("UNSAFE_REDIRECT");
      url = c.url; continue;
    }
    return { finalUrl: url, status: r.status, headers: r.headers, body: charset(r.headers, r.body).decode(r.body), bytes: r.body.length, truncated: r.truncated, redirects, ttfbMs: r.ttfbMs, tls: r.tls };
  }
}
