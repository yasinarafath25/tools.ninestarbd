import type { Tx } from "@/lib/db";
import { signFile } from "@/lib/security/tokens";
import { accepted, consume, type Ctx } from "./handler";
import { createJob } from "./jobs";
import { requireWorker } from "./scans";

/** Published content never changes, so an existing file for the same language is reused. */
export async function requestPdf(tx: Tx, c: Ctx<{ locale: string }>, parent: "report_id" | "revision_id", id: string, principal: { ownerId: string | null; anonHash: string | null }) {
  requireWorker();
  const f = await tx.one<{ id: string }>(`select id from public.report_files where ${parent}=$1 and locale=$2 and expires_at > now() order by created_at desc limit 1`, [id, c.body.locale]);
  if (f) return { fileUrl: signFile(f.id) };
  return accepted(await createJob(tx, c, parent === "report_id" ? "report_pdf" : "revision_pdf", { [parent === "report_id" ? "reportId" : "revisionId"]: id, locale: c.body.locale },
    () => consume(tx, `pdf:${principal.ownerId ?? c.ip}`, 60, 3600), principal));
}
