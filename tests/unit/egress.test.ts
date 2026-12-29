import { createServer, request } from "node:http";
import { connect } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Egress, publicEgress, startProxy } from "@worker/scan/egress";
import { safeFetch } from "@worker/scan/fetch";
import { fixtureHost, startFixtures } from "../fixtures/sites";

let fx: Awaited<ReturnType<typeof startFixtures>>, egress: Egress, canaryHits = 0;
const canary = createServer((_q, r) => { canaryHits++; r.end("secret"); });
const never = new AbortController().signal;
beforeAll(async () => {
  fx = await startFixtures(); const map = JSON.parse(fx.map) as Record<string, number>;
  await new Promise<void>((r) => canary.listen(0, "127.0.0.1", r));
  const strict = publicEgress(async () => [{ address: "127.0.0.1", family: 4 }]);
  egress = { allowHost: (h) => h in map, resolve: async (h, p) => (h in map && p === 80 ? { ip: "127.0.0.1", port: map[h]!, family: 4 } : strict.resolve(h, p)) };
});
afterAll(async () => { await fx.stop(); canary.close(); });
const get = (site: string, o = {}) => safeFetch(egress, new URL(`http://${fixtureHost(site)}/`), { signal: never, ...o });
const code = (p: Promise<unknown>) => p.then(() => "resolved", (e) => e.code as string);

describe("address rules at connection time", () => {
  const one = (...a: string[]) => publicEgress(async () => a.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })));
  it("refuses private, metadata, mapped and mixed answers", async () => {
    for (const ips of [["127.0.0.1"], ["169.254.169.254"], ["10.1.2.3"], ["::1"], ["::ffff:127.0.0.1"], ["8.8.8.8", "10.0.0.1"], ["8.8.8.8", "::1"]]) expect(await code(one(...ips).resolve("site.com", 443))).toBe("BLOCKED_ADDRESS");
  });
  it("returns the checked address, and refuses other ports, literals and empty answers", async () => {
    expect(await one("8.8.8.8").resolve("site.com", 443)).toEqual({ ip: "8.8.8.8", port: 443, family: 4 });
    expect(await code(one("8.8.8.8").resolve("site.com", 6379))).toBe("BLOCKED_PORT");
    expect(await code(one("8.8.8.8").resolve("8.8.8.8", 80))).toBe("BLOCKED_HOST");
    expect(await code(one().resolve("site.com", 80))).toBe("HOST_NOT_FOUND");
  });
  it("defeats DNS rebinding: the second, private answer is caught on the next connection", async () => {
    let n = 0; const flip = publicEgress(async () => [{ address: n++ ? "127.0.0.1" : "8.8.8.8", family: 4 }]);
    expect((await flip.resolve("site.com", 80)).ip).toBe("8.8.8.8");
    expect(await code(safeFetch(flip, new URL("http://site.com/"), { signal: never }))).toBe("BLOCKED_ADDRESS");
  });
});
describe("safeFetch", () => {
  it("follows checked redirects and records the chain", async () => {
    const r = await get("hop"); expect(r.finalUrl.host).toBe(fixtureHost("good")); expect(r.redirects.map((h) => h.status)).toEqual([301, 302]); expect(r.body).toContain("Riverside");
  });
  it("refuses redirects to loopback and metadata addresses, and redirect loops", async () => {
    expect(await code(get("inward"))).toBe("UNSAFE_REDIRECT"); expect(await code(get("metadata"))).toBe("UNSAFE_REDIRECT"); expect(await code(get("loop"))).toBe("TOO_MANY_REDIRECTS");
  });
  it("stops at the size limit, the time limit and on cancel", async () => {
    const big = await get("big"); expect(big.truncated).toBe(true); expect(big.bytes).toBe(2_000_000);
    expect(await code(get("slow", { timeoutMs: 150 }))).toBe("TIMEOUT");
    const c = new AbortController(); const p = safeFetch(egress, new URL(`http://${fixtureHost("slow")}/`), { signal: c.signal }); setTimeout(() => c.abort(new Error("stop")), 50);
    await expect(p).rejects.toThrow("stop");
  });
  it("limits decompressed size, so a compressed bomb is cut", async () => {
    const bomb = createServer((_q, r) => { r.writeHead(200, { "content-encoding": "gzip", "content-type": "text/html" }).end(gzipSync(Buffer.alloc(50_000_000))); });
    await new Promise<void>((r) => bomb.listen(0, "127.0.0.1", r)); const port = (bomb.address() as { port: number }).port;
    const r = await safeFetch({ allowHost: () => true, resolve: async () => ({ ip: "127.0.0.1", port, family: 4 }) }, new URL("http://bomb.example.com/"), { signal: never });
    bomb.close(); expect(r).toMatchObject({ truncated: true, bytes: 2_000_000 });
  });
});
describe("browser proxy", () => {
  const ask = (port: number, path: string, method = "GET") => new Promise<number>((r) => request({ host: "127.0.0.1", port, path, method }, (x) => { x.resume(); r(x.statusCode!); }).end());
  const tunnel = (port: number, target: string) => new Promise<string>((r) => { const s = connect(port, "127.0.0.1", () => s.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`)); s.once("data", (d) => { r(d.toString().split("\r\n")[0]!); s.destroy(); }); });
  it("passes allowed sites and blocks everything internal without touching it", async () => {
    const p = await startProxy(egress), c = (canary.address() as { port: number }).port;
    expect(await ask(p.port, `http://${fixtureHost("good")}/`)).toBe(200);
    for (const u of [`http://127.0.0.1:${c}/`, `http://localhost:${c}/`, "http://localhost/", "http://169.254.169.254/latest", "http://[::1]/", "http://rebind.example.com/", "http://2130706433/", "file:///etc/passwd", "/"]) expect(await ask(p.port, u), u).toBe(403);
    expect(await ask(p.port, `http://${fixtureHost("good")}/`, "POST")).toBe(403);
    for (const t of [`127.0.0.1:${c}`, "127.0.0.1:443", "localhost:443", "[::1]:443", "rebind.example.com:443", "example.com:22"]) expect(await tunnel(p.port, t), t).toContain("403");
    await p.close(); expect(canaryHits).toBe(0);
  });
  it("cuts connections once the byte budget is spent", async () => {
    const p = await startProxy(egress, { maxBytes: 100_000, maxConnections: 8, idleMs: 5000 });
    await new Promise<void>((r) => { request({ host: "127.0.0.1", port: p.port, path: `http://${fixtureHost("big")}/` }, (x) => { x.resume(); x.on("close", r); x.on("error", () => r()); }).on("error", () => r()).end(); });
    expect(p.bytes()).toBeLessThan(1_000_000); await p.close();
  });
});
