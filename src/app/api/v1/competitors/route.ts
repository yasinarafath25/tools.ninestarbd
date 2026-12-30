import { CompetitorRequest } from "@contracts";
import { asService } from "@/lib/db";
import { competitorKey } from "@/lib/security/url-policy";
import { ApiError } from "@/server/errors";
import { accepted, route } from "@/server/handler";
import { runInBackground } from "@/server/inline";
import { createJob } from "@/server/jobs";
import { chargeScans, requireSafeUrl, requireScans, requireTool } from "@/server/scans";

/** Without a worker the scan continues in this function after the reply is sent. */
export const maxDuration = 300;
export const POST = route({ auth: "optional", body: CompetitorRequest, idempotent: true }, async (c) => {
  await requireTool("competitor"); await requireScans();
  const urls = [requireSafeUrl("primaryUrl", c.body.primaryUrl), ...c.body.competitorUrls.map((u, i) => requireSafeUrl(`competitorUrls.${i}`, u))], keys = urls.map(competitorKey);
  const twin = keys.findIndex((k, i) => keys.indexOf(k) !== i);
  if (twin > 0) throw new ApiError("VALIDATION", { [`competitorUrls.${twin - 1}`]: "duplicate" });
  const [primaryUrl, ...competitorUrls] = urls.map(String);
  const job = await asService((tx) => createJob(tx, c, "competitor_audit", { primaryUrl, competitorUrls, locale: c.body.locale }, () => chargeScans(tx, c, urls.length)));
  runInBackground(job.jobId);
  return accepted(job);
});
