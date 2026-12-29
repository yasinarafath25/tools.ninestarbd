import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { isFixtureHost } from "@/lib/security/fixtures";
import { isolationVerified, launchIsolated } from "./browser";
import type { Egress } from "./egress";

export interface LabResult { provider: "lighthouse" | "pagespeed"; version: string; scores: Record<string, number | null>; audits: Record<string, number | null>; blockedRequests: number }
export type LabOutcome = { ok: true; lab: LabResult } | { ok: false; reason: string };
/** Availability and provenance travel with every result; a failure is a reason, never a number. */
export type LabProvider = (url: URL, o: { egress: Egress; signal: AbortSignal; timeoutMs: number }) => Promise<LabOutcome>;

export const localLighthouse: LabProvider = async (url, { egress, signal, timeoutMs }) => {
  if (!(await isolationVerified())) return { ok: false, reason: "isolation_unverified" };
  if (signal.aborted) return { ok: false, reason: "timeout" };
  const iso = await launchIsolated(egress).catch(() => null);
  if (!iso) return { ok: false, reason: "provider_unavailable" };
  try {
    return await new Promise<LabOutcome>((resolve) => {
      const child = fork(fileURLToPath(new URL("./lighthouse-child.ts", import.meta.url)), [url.toString(), String(iso.chrome.port)], { execArgv: ["--import", "tsx", "--max-old-space-size=768"], env: { NODE_ENV: "production", PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMPDIR: process.env.TMPDIR }, stdio: "ignore" });
      const end = (o: LabOutcome) => { clearTimeout(timer); signal.removeEventListener("abort", stop); child.kill(); resolve(o); };
      const stop = () => end({ ok: false, reason: "timeout" }), timer = setTimeout(stop, timeoutMs);
      signal.addEventListener("abort", stop, { once: true });
      child.once("message", (m: { error?: string; version: string; scores: Record<string, number | null>; audits: Record<string, number | null> }) => {
        if (m.error) { log.warn("lighthouse.failed", { reason: m.error }); end({ ok: false, reason: "provider_failed" }); }
        else end({ ok: true, lab: { provider: "lighthouse", version: m.version, scores: m.scores, audits: m.audits, blockedRequests: iso.proxy.blocked.length } });
      });
      child.once("exit", () => end({ ok: false, reason: "provider_failed" })); child.once("error", () => end({ ok: false, reason: "provider_failed" }));
    });
  } finally { await iso.close(); }
};
export const pageSpeed = (key: string, fetcher: typeof fetch = fetch): LabProvider => async (url, { signal, timeoutMs }) => {
  const q = new URLSearchParams({ url: url.toString(), strategy: "mobile" });
  for (const c of ["performance", "accessibility", "best-practices", "seo"]) q.append("category", c);
  try {
    const r = await fetcher(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) });
    if (r.status === 429) return { ok: false, reason: "provider_quota" };
    const l = r.ok ? ((await r.json()) as { lighthouseResult?: { lighthouseVersion: string; runtimeError?: { code: string }; categories: Record<string, { score: number | null }>; audits: Record<string, { numericValue?: number }> } }).lighthouseResult : undefined;
    if (!l || (l.runtimeError && l.runtimeError.code !== "NO_ERROR")) return { ok: false, reason: "provider_failed" };
    return { ok: true, lab: { provider: "pagespeed", version: l.lighthouseVersion, blockedRequests: 0, scores: Object.fromEntries(Object.entries(l.categories).map(([k, c]) => [k, c.score])), audits: Object.fromEntries(["largest-contentful-paint", "cumulative-layout-shift", "total-blocking-time"].map((k) => [k, l.audits[k]?.numericValue ?? null])) } };
  } catch (e) { return { ok: false, reason: (e as Error).name === "TimeoutError" || signal.aborted ? "timeout" : "provider_unavailable" }; }
};
/** PageSpeed when a key is configured, otherwise the isolated local browser. Fixtures never leave this machine. */
export const defaultLab: LabProvider = (url, o) => (env().PAGESPEED_API_KEY && !isFixtureHost(url.hostname) ? pageSpeed(env().PAGESPEED_API_KEY!) : localLighthouse)(url, o);
