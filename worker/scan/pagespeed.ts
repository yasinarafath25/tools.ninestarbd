import type { Egress } from "./egress";

export interface LabResult { provider: "lighthouse" | "pagespeed"; version: string; scores: Record<string, number | null>; audits: Record<string, number | null>; blockedRequests: number }
export type LabOutcome = { ok: true; lab: LabResult } | { ok: false; reason: string };
/** Availability and provenance travel with every result; a failure is a reason, never a number. */
export type LabProvider = (url: URL, o: { egress: Egress; signal: AbortSignal; timeoutMs: number }) => Promise<LabOutcome>;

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
