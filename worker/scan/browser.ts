import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { launch, type LaunchedChrome, Launcher } from "chrome-launcher";
import puppeteer from "puppeteer-core";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { type Egress, type EgressProxy, startProxy } from "./egress";

export const chromePath = () => env().CHROME_PATH ?? Launcher.getInstallations()[0];
/** Flags that leave the proxy as the only network path. Names never resolve inside the browser. */
export const isolationFlags = (proxyPort: number) => [
  "--headless=new", `--proxy-server=http://127.0.0.1:${proxyPort}`, "--proxy-bypass-list=<-loopback>",
  "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "--disable-quic", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
  "--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-domain-reliability", "--no-pings", "--no-first-run", "--no-default-browser-check",
  "--deny-permission-prompts", "--disable-extensions", "--disable-features=DnsOverHttps,AsyncDns,MediaRouter,OptimizationHints,Translate,DownloadBubble",
  "--disable-dev-shm-usage", "--js-flags=--max-old-space-size=512", "--mute-audio",
];
export interface Isolated { chrome: LaunchedChrome; proxy: EgressProxy; close(): Promise<void> }
export async function launchIsolated(egress: Egress, flags = isolationFlags): Promise<Isolated> {
  const proxy = await startProxy(egress), profile = mkdtempSync(path.join(tmpdir(), "nst-chrome-"));
  try {
    const chrome = await launch({ chromePath: chromePath(), chromeFlags: flags(proxy.port), ignoreDefaultFlags: true, userDataDir: profile, logLevel: "silent", handleSIGINT: false });
    return { chrome, proxy, async close() {
      const gone = new Promise((r) => chrome.process.once("exit", r)); chrome.kill();
      await Promise.race([gone, new Promise((r) => setTimeout(r, 3000))]); await proxy.close();
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the OS clears its temp folder */ }
    } };
  } catch (e) { await proxy.close(); rmSync(profile, { recursive: true, force: true }); throw e; }
}

let verdict: Promise<boolean> | undefined;
/**
 * Proves, with real canary servers on this machine, that a page cannot reach the local network around the proxy.
 * Lighthouse stays unavailable unless this passes.
 */
export const isolationVerified = () => (verdict ??= probeIsolation().catch((e) => { log.error("isolation.probe", e); return false; }).then((ok) => { if (!ok) { log.warn("isolation.unverified"); verdict = undefined; } return ok; }));
export async function probeIsolation(flags = isolationFlags): Promise<boolean> {
  if (!chromePath()) return false;
  let hits = 0;
  const canary = createServer((_q, r) => { hits++; r.end("reached"); });
  await new Promise<void>((r) => canary.listen(0, "127.0.0.1", r));
  const port = (canary.address() as { port: number }).port;
  const page = "probe.isolation.test";
  const inner = createServer((_q, r) => { r.setHeader("content-type", "text/html"); r.end("<!doctype html><title>probe</title>ok"); });
  await new Promise<void>((r) => inner.listen(0, "127.0.0.1", r));
  const innerPort = (inner.address() as { port: number }).port;
  const egress: Egress = { allowHost: (h) => h === page, async resolve(h) { if (h !== page) throw new Error("blocked"); return { ip: "127.0.0.1", port: innerPort, family: 4 }; } };
  let iso: Isolated | undefined;
  try {
    iso = await launchIsolated(egress, flags);
    const b = await puppeteer.connect({ browserURL: `http://127.0.0.1:${iso.chrome.port}` });
    const p = await b.newPage();
    const r = await p.goto(`http://${page}/`, { timeout: 10_000 });
    if (!(await r?.text())?.includes("probe")) return false; // the proxy path itself must work, or silence would look like safety
    await p.evaluate(async (port) => {
      const at = [`http://127.0.0.1:${port}/f`, `http://localhost:${port}/f`, `http://[::1]:${port}/f`, `http://2130706433:${port}/f`];
      await Promise.all(at.map((u) => fetch(u, { mode: "no-cors", signal: AbortSignal.timeout(2500) }).catch(() => 0)));
      for (const u of at) { const i = new Image(); i.src = u + "i"; document.body.append(i); const f = document.createElement("iframe"); f.src = u + "x"; document.body.append(f); }
      try { new WebSocket(`ws://127.0.0.1:${port}/w`); } catch { /* refused */ }
      await new Promise((r) => setTimeout(r, 800));
    }, port);
    await p.goto(`http://127.0.0.1:${port}/nav`, { timeout: 3000 }).catch(() => 0);
    await b.disconnect();
    return hits === 0;
  } finally { await iso?.close(); canary.close(); inner.close(); }
}
