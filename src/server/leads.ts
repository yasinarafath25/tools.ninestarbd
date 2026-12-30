import type { LeadPatch, LeadRequest } from "@contracts";
import type { z } from "zod";
import { asService, type Tx } from "@/lib/db";
import { asStaff, OWNER } from "./owner";
import { ApiError } from "./errors";
import { type Ctx, once } from "./handler";
import { findReport, REPORT_COLUMNS, type ReportRow, toView } from "./reports";

/** Written under the service role in the caller's transaction, so an action and its record succeed or fail together. */
export async function audit(tx: Tx, actor: string, action: string, targetType: string, targetId: string | null, meta: Record<string, string | number | boolean | null> = {}, then: "authenticated" | "service_role" = actor === OWNER ? "service_role" : "authenticated") {
  await tx.query("set local role service_role");
  await tx.query("insert into public.audit_events (actor_id, action, target_type, target_id, metadata_redacted) values ($1,$2,$3,$4,$5)", [actor === OWNER ? null : actor, action, targetType, targetId, JSON.stringify(actor === OWNER ? { ...meta, by: OWNER } : meta)]);
  await tx.query(`set local role ${then}`);
}
export const createLead = (c: Ctx<z.infer<typeof LeadRequest>>) => asService((tx) => once(tx, c.idempotency, async () => {
  const b = c.body; if (b.reportId) await findReport(tx, b.reportId, c);
  return (await tx.one<{ id: string }>("insert into public.leads (report_id, contact_name, email, business, message, consent_at, consent_version) values ($1,$2,$3,$4,$5,now(),$6) returning id", [b.reportId ?? null, b.name, b.email, b.business, b.message, b.consentVersion]))!;
}));
export interface LeadView { id: string; name: string; email: string; business: string; message: string; status: string; assignedTo: string | null; reportId: string | null; createdAt: string; updatedAt: string }
const LEAD = `id, contact_name as name, email, business, message, status, assigned_to as "assignedTo", report_id as "reportId", created_at as "createdAt", updated_at as "updatedAt"`;
export async function listLeads(u: string, q: URLSearchParams) {
  const status = q.get("status"), limit = Math.min(100, Math.max(1, Number(q.get("limit")) || 25)), offset = Math.min(10_000, Math.max(0, Number(q.get("offset")) || 0));
  if (status && !["NEW", "CONTACTED", "QUALIFIED", "WON", "LOST"].includes(status)) throw new ApiError("VALIDATION", { status: "invalid" });
  const items = await asStaff(u, (tx) => tx.query<LeadView>(`select ${LEAD} from public.leads where ($1::text is null or status=$1) order by created_at desc, id limit $2 offset $3`, [status, limit + 1, offset]));
  return { items: items.slice(0, limit), more: items.length > limit };
}
export const patchLead = (u: string, id: string, b: z.infer<typeof LeadPatch>) => asStaff(u, async (tx) => {
  const before = await tx.one<LeadView>(`select ${LEAD} from public.leads where id=$1 for update`, [id]); if (!before) throw new ApiError("NOT_FOUND");
  const r = await tx.one<LeadView>(`update public.leads set status=$2, assigned_to=$3 where id=$1 returning ${LEAD}`, [id, b.status ?? before.status, b.assignedTo === undefined ? before.assignedTo : b.assignedTo]);
  await audit(tx, u, "lead.updated", "lead", id, { from: before.status, to: r!.status, reassigned: before.assignedTo !== r!.assignedTo }); return r;
}).catch((e) => { throw (e as { code?: string }).code === "23503" ? new ApiError("VALIDATION", { assignedTo: "not_staff" }) : e; });
export const listNotes = (u: string, id: string) => asStaff(u, async (tx) => { if (!(await tx.one("select 1 from public.leads where id=$1", [id]))) throw new ApiError("NOT_FOUND"); return { items: await tx.query(`select id, note, author_id as "authorId", created_at as "createdAt" from public.lead_notes where lead_id=$1 order by created_at`, [id]) }; });
export const addNote = (u: string, id: string, note: string) => asStaff(u, async (tx) => {
  if (!(await tx.one("select 1 from public.leads where id=$1", [id]))) throw new ApiError("NOT_FOUND");
  await tx.query("insert into public.lead_notes (lead_id, author_id, note) values ($1,$2,$3)", [id, u === OWNER ? null : u, note]); await tx.query("update public.leads set status=status where id=$1", [id]); return null; // counts as activity for retention
});
/** The person chose to attach this report when they wrote to us. That is the only way staff can open a private report. */
export const leadReport = (u: string, id: string) => asStaff(u, async (tx) => {
  const l = await tx.one<{ report_id: string | null }>("select report_id from public.leads where id=$1", [id]); if (!l?.report_id) throw new ApiError("NOT_FOUND");
  await audit(tx, u, "lead.report_opened", "lead", id); await tx.query("set local role service_role");
  const r = await tx.one<ReportRow>(`select ${REPORT_COLUMNS} from public.reports where id=$1 and expires_at > now()`, [l.report_id]); if (!r) throw new ApiError("NOT_FOUND"); return toView(r);
});
/** Quotes every cell and defuses values that a spreadsheet would run as a formula. */
export const csvCell = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return `"${(/^[\s]*[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
export const exportLeads = (u: string) => asStaff(u, async (tx) => {
  const rows = await tx.query<LeadView>(`select ${LEAD} from public.leads order by created_at desc limit 10000`); await audit(tx, u, "lead.exported", "lead", null, { rows: rows.length });
  const cols = ["createdAt", "status", "name", "email", "business", "message"] as const; return "\ufeff" + [cols.map(csvCell).join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\r\n") + "\r\n";
});
