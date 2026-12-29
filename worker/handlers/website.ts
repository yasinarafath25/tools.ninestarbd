import { WebsiteResult } from "@contracts";
import type { Tx } from "@/lib/db";
import { findingsFor, WEB_LIMITATIONS, WEB_RULES_VERSION } from "@/features/website-audit/rules";
import { insertReport } from "@/server/reports";
import type { Metric, SiteScan } from "@contracts";
import type { Handler } from "../queue/runner";
import { tx } from "../db";
import { defaultEgress } from "../scan/egress";
import type { LabProvider } from "../scan/pagespeed";
import { ENGINE_VERSION, PROFILE, SCAN_DEADLINE_MS, scanSite } from "../scan/scan";
import { normalizeUrl } from "@/lib/security/url-policy";
import { sha256 } from "@/lib/security/tokens";

export const isComplete = (s: SiteScan) => s.coverage.measured === s.coverage.total;
export async function saveMetrics(t: Tx, reportId: string, metrics: Metric[], prefix = "") {
  if (!metrics.length) return;
  await t.query(`insert into public.audit_metrics (report_id, metric_key, value_json, unit, source_type, evidence_json, measured_at, unavailable_reason)
    select $1, $2::text || (m->>'key'), nullif(m->'value','null'::jsonb), m->>'unit', m->>'sourceType', m->'evidence', (m->>'measuredAt')::timestamptz, m->>'unavailableReason' from jsonb_array_elements($3::jsonb) m`, [reportId, prefix, JSON.stringify(metrics)]);
}
// Addresses with a query string can carry personal data, so they are never cached.
const cacheable = (url: URL) => !url.search;
const cacheKey = (url: URL) => sha256(normalizeUrl(url));
export async function cacheScan(url: URL, s: SiteScan) {
  if (!cacheable(url) || !isComplete(s)) return;
  await tx((t) => t.query(`insert into public.scan_cache values ($1,$2,$3,$4,$5, now() + interval '24 hours') on conflict (url_key, profile, engine_version) do update set result_json=excluded.result_json, measured_at=excluded.measured_at, expires_at=excluded.expires_at`, [cacheKey(url), PROFILE, ENGINE_VERSION, JSON.stringify(s), s.measuredAt]));
}
export async function cachedScan(url: URL): Promise<SiteScan | null> {
  if (!cacheable(url)) return null;
  const r = await tx((t) => t.one<{ result_json: SiteScan }>("select result_json from public.scan_cache where url_key=$1 and profile=$2 and engine_version=$3 and measured_at > now() - interval '24 hours'", [cacheKey(url), PROFILE, ENGINE_VERSION]));
  return r && { ...r.result_json, url: url.toString() };
}
export const websiteHandler = (lab: LabProvider): Handler => ({
  deadlineMs: () => SCAN_DEADLINE_MS + 10_000,
  async run(job, { signal, progress }) {
    const input = job.input_json as { url: string; locale: string }, url = new URL(input.url);
    const scan = await scanSite(url, { egress: defaultEgress(), lab, signal, onStep: (step) => progress({ step }) });
    await cacheScan(url, scan);
    const result = WebsiteResult.parse({ ...scan, cached: false, rulesVersion: WEB_RULES_VERSION, findings: findingsFor(scan.metrics), limitations: [...WEB_LIMITATIONS] });
    const status = isComplete(scan) ? "succeeded" : "partial", demo = scan.metrics.some((m) => m.sourceType === "demo");
    return { status, async save(t) {
      const id = await insertReport(t, { ownerId: job.owner_id, anonHash: job.anonymous_token_hash }, { jobId: job.id, kind: "website", schemaVersion: 1, engineVersion: `${ENGINE_VERSION} / ${WEB_RULES_VERSION}`, sourceType: demo ? "demo" : "measured", status, title: url.hostname, input, result });
      await saveMetrics(t, id, scan.metrics);
    } };
  },
});
