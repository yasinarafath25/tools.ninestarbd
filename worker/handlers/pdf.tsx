import { randomUUID } from "node:crypto";
import type { Currency, Locale, ProposalContent } from "@contracts";
import { proposalDoc } from "@/features/proposal/doc";
import { totals } from "@/features/proposal/totals";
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
/** Prints one published revision. Drafts are never printed. */
export const revisionPdfHandler: Handler = {
  deadlineMs: () => 60_000,
  async run(job) {
    const { revisionId, locale } = job.input_json as { revisionId: string; locale: Locale };
    const r = await tx((t) => t.one<{ title: string; name: string; company: string; revision_no: number; content_json: ProposalContent; currency: Currency; published_at: string }>("select p.title, c.name, c.company, r.revision_no, r.content_json, r.currency, r.published_at from public.proposal_revisions r join public.proposals p on p.id=r.proposal_id join public.clients c on c.id=p.client_id where r.id=$1 and r.state='published'", [revisionId]));
    if (!r) throw new JobError("REPORT_GONE");
    const doc = proposalDoc(makeKit(locale, messagesFor(locale)), { title: r.title, client: r, revisionNo: r.revision_no, publishedAt: r.published_at, currency: r.currency, content: r.content_json, totals: totals(r.content_json.pricing) });
    return storePdf(job, await renderPdf(<ReportView doc={doc} />, { locale, title: doc.title }), "revision_id", revisionId, locale, new Date(Date.now() + 180 * 86_400_000).toISOString());
  },
};
