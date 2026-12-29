import { CompetitorRequest } from "@contracts";
import { asService } from "@/lib/db";
import { competitorKey } from "@/lib/security/url-policy";
import { ApiError } from "@/server/errors";
import { accepted, route } from "@/server/handler";
import { createJob } from "@/server/jobs";
import { chargeScans, requireSafeUrl, requireWorker } from "@/server/scans";

export const POST = route({ auth: "optional", body: CompetitorRequest, idempotent: true }, async (c) => {
  requireWorker();
  const urls = [requireSafeUrl("primaryUrl", c.body.primaryUrl), ...c.body.competitorUrls.map((u, i) => requireSafeUrl(`competitorUrls.${i}`, u))], keys = urls.map(competitorKey);
  const twin = keys.findIndex((k, i) => keys.indexOf(k) !== i);
  if (twin > 0) throw new ApiError("VALIDATION", { [`competitorUrls.${twin - 1}`]: "duplicate" });
  const [primaryUrl, ...competitorUrls] = urls.map(String);
  return accepted(await asService((tx) => createJob(tx, c, "competitor_audit", { primaryUrl, competitorUrls, locale: c.body.locale }, () => chargeScans(tx, c, urls.length))));
});
