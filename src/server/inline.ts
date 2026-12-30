import { after } from "next/server";
import { env } from "@/lib/env";
import { settings } from "@/lib/settings";
import { log } from "@/lib/log";
import { isFixtureHost } from "@/lib/security/fixtures";
import { competitorHandler } from "@worker/handlers/competitor";
import { websiteHandler } from "@worker/handlers/website";
import { MAX_ATTEMPTS } from "@worker/queue/jobs";
import { type Handlers, runJob } from "@worker/queue/runner";
import { type LabProvider, pageSpeed } from "@worker/scan/pagespeed";
import { asService } from "@/lib/db";

const labByKey: LabProvider = async (url, o) => { const { pagespeedKey } = await settings(); return pagespeedKey ? pageSpeed(pagespeedKey)(url, o) : { ok: false, reason: "provider_unavailable" }; };
/** Pages are read here with the same address rules as in the worker; the browser measurement happens at Google. */
const lab: LabProvider = async (url, o) => (isFixtureHost(url.hostname) ? { ok: false, reason: "provider_unavailable" } : labByKey(url, o));
const handlers: Handlers = { website_audit: websiteHandler(lab), competitor_audit: competitorHandler(lab, true) };

export async function runInline(jobId: string) {
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    await runJob(jobId, handlers, 3000);
    const j = await asService((tx) => tx.one<{ status: string }>("select status from public.jobs where id=$1", [jobId]));
    if (j?.status !== "queued") return; // only a temporary failure puts a job back in the queue
    await new Promise((r) => setTimeout(r, 1000 * 2 ** (i + 1)));
  }
}
export function runInBackground(jobId: string) {
  if (env().WORKER_ENABLED) return;
  after(() => runInline(jobId).catch((e) => log.error("inline.failed", e, { jobId })));
}
