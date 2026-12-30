import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { settings } from "@/lib/settings";
import { tx } from "../db";
import { log } from "@/lib/log";
import { isFixtureHost } from "@/lib/security/fixtures";
import { isolationVerified, launchIsolated } from "./browser";
import { type LabOutcome, type LabProvider, pageSpeed } from "./pagespeed";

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
/** PageSpeed when a key is configured, otherwise the isolated local browser. Fixtures never leave this machine. */
export const defaultLab: LabProvider = async (url, o) => { const key = isFixtureHost(url.hostname) ? null : (await settings(tx)).pagespeedKey; return (key ? pageSpeed(key) : localLighthouse)(url, o); };
