import { CompetitorResult, type CompetitorSite, type SiteScan } from "@contracts";
import { COMPARE_VERSION, compareSites, COMPETITOR_LIMITATIONS, gapsFor } from "@/features/competitor/compare";
import { WEB_RULES_VERSION } from "@/features/website-audit/rules";
import { insertReport } from "@/server/reports";
import { JobError, TransientError } from "../queue/jobs";
import type { Handler } from "../queue/runner";
import { defaultEgress } from "../scan/egress";
import type { LabProvider } from "../scan/pagespeed";
import { ENGINE_VERSION, SCAN_DEADLINE_MS, scanSite } from "../scan/scan";
import { cachedScan, cacheScan, isComplete, saveMetrics } from "./website";

type Input = { primaryUrl: string; competitorUrls: string[]; locale: string };
/** `together` scans all sites at once. Use it only when the lab runs elsewhere; on one machine they would slow each other down. */
export const competitorHandler = (lab: LabProvider, together = false): Handler => ({
  deadlineMs: (job) => (1 + (job.input_json as unknown as Input).competitorUrls.length) * (SCAN_DEADLINE_MS + 5000),
  async run(job, { signal, progress }) {
    const input = job.input_json as unknown as Input, urls = [input.primaryUrl, ...input.competitorUrls].map((u) => new URL(u));
    const states = urls.map((u) => ({ url: u.toString(), state: "queued" })), show = () => progress({ sites: states.map((s) => ({ ...s })) }); show();
    const sites: CompetitorSite[] = [];
    const visit = async (i: number, url: URL) => {
      const base = { role: i === 0 ? ("primary" as const) : ("competitor" as const), url: url.toString() };
      states[i]!.state = "running"; show();
      try {
        const cached = await cachedScan(url), scan: SiteScan = cached ?? (await scanSite(url, { egress: defaultEgress(), lab, signal }));
        if (!cached) await cacheScan(url, scan);
        sites[i] = ({ ...base, status: isComplete(scan) ? "succeeded" : "partial", errorCode: null, cached: !!cached, scan });
      } catch (e) {
        signal.throwIfAborted();
        if (!(e instanceof JobError || e instanceof TransientError)) throw e;
        sites[i] = ({ ...base, status: "failed", errorCode: e.code, cached: false, scan: null }); // the other sites go on
      }
      states[i]!.state = sites[i]!.status; show();
    };
    if (together) await Promise.all(urls.map((u, i) => visit(i, u))); else for (const [i, u] of urls.entries()) await visit(i, u);
    if (sites.every((s) => !s.scan)) throw new JobError("ALL_FAILED");
    const comparison = compareSites(sites), scans = sites.flatMap((s) => (s.scan ? [s.scan] : []));
    const result = CompetitorResult.parse({ rulesVersion: `${COMPARE_VERSION} / ${WEB_RULES_VERSION}`, sites, comparison, findings: gapsFor(sites, comparison), limitations: [...COMPETITOR_LIMITATIONS], coverage: { measured: sites.filter((s) => s.scan).length, total: sites.length } });
    const status = sites.every((s) => s.status === "succeeded") ? "succeeded" : "partial", demo = scans.some((s) => s.metrics.some((m) => m.sourceType === "demo"));
    return { status, async save(t) {
      const id = await insertReport(t, { ownerId: job.owner_id, anonHash: job.anonymous_token_hash }, { jobId: job.id, kind: "competitor", schemaVersion: 1, engineVersion: `${ENGINE_VERSION} / ${COMPARE_VERSION}`, sourceType: demo ? "demo" : "measured", status, title: urls[0]!.hostname, input, result });
      for (const [i, s] of sites.entries()) if (s.scan) await saveMetrics(t, id, s.scan.metrics, `site${i}:`);
    } };
  },
});
