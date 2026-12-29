import { AuditRequest } from "@contracts";
import { asService } from "@/lib/db";
import { accepted, route } from "@/server/handler";
import { createJob } from "@/server/jobs";
import { chargeScans, requireSafeUrl, requireWorker } from "@/server/scans";
export const POST = route({ auth: "optional", body: AuditRequest, idempotent: true }, async (c) => {
  requireWorker();
  const url = requireSafeUrl("url", c.body.url).toString();
  return accepted(await asService((tx) => createJob(tx, c, "website_audit", { url, locale: c.body.locale }, () => chargeScans(tx, c, 1))));
});
