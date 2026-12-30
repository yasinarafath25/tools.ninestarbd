import { AuditRequest } from "@contracts";
import { asService } from "@/lib/db";
import { accepted, route } from "@/server/handler";
import { runInBackground } from "@/server/inline";
import { createJob } from "@/server/jobs";
import { chargeScans, requireSafeUrl, requireScans, requireTool } from "@/server/scans";
/** Without a worker the scan continues in this function after the reply is sent. */
export const maxDuration = 300;
export const POST = route({ auth: "optional", body: AuditRequest, idempotent: true }, async (c) => {
  await requireTool("website"); await requireScans();
  const url = requireSafeUrl("url", c.body.url).toString();
  const job = await asService((tx) => createJob(tx, c, "website_audit", { url, locale: c.body.locale }, () => chargeScans(tx, c, 1)));
  runInBackground(job.jobId);
  return accepted(job);
});
