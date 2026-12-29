import { randomUUID } from "node:crypto";
import type { Locale } from "@contracts";
import { buildDoc } from "@/features/docs";
import { messagesFor } from "@/i18n/messages";
import type { Tx } from "@/lib/db";
import { makeKit } from "@/lib/report/kit";
import { ReportView } from "@/lib/report/view";
import { storage } from "@/lib/storage";
import { REPORT_COLUMNS, type ReportRow, toView } from "@/server/reports";
import { tx } from "../db";
import { renderPdf } from "../pdf/render";
import { type Job, JobError } from "../queue/jobs";
import type { Handler, Outcome } from "../queue/runner";

export async function storePdf(job: Job, pdf: Uint8Array, parent: "report_id" | "revision_id", parentId: string, locale: Locale, expiresAt: string): Promise<Outcome> {
  const key = `${randomUUID()}.pdf`;
  await storage().put(key, pdf);
  return { status: "succeeded", async save(t: Tx) {
    const f = await t.one<{ id: string }>(`insert into public.report_files (${parent}, locale, storage_path, byte_size, expires_at) values ($1,$2,$3,$4,$5) returning id`, [parentId, locale, key, pdf.length, expiresAt]);
    await t.query("update public.jobs set progress_json=$2 where id=$1", [job.id, JSON.stringify({ fileId: f!.id })]);
  } };
}
export const reportPdfHandler: Handler = {
  deadlineMs: () => 60_000,
  async run(job) {
    const { reportId, locale } = job.input_json as { reportId: string; locale: Locale };
    const row = await tx((t) => t.one<ReportRow>(`select ${REPORT_COLUMNS} from public.reports where id=$1 and expires_at > now()`, [reportId]));
    if (!row) throw new JobError("REPORT_GONE");
    const k = makeKit(locale, messagesFor(locale)), doc = buildDoc(k, toView(row));
    return storePdf(job, await renderPdf(<ReportView doc={doc} />, { locale, title: doc.title }), "report_id", reportId, locale, row.expires_at);
  },
};
