import type { Tx } from "@/lib/db";
import { asService, asUser } from "@/lib/db";
import type { ReportKind, ReportView } from "@/lib/report/types";
import { storage } from "@/lib/storage";
import { ApiError } from "./errors";
import type { Ctx } from "./handler";
import { ACCESS_SQL, accessArgs } from "./jobs";

export interface ReportRow { id: string; kind: ReportKind; title: string; status: "succeeded" | "partial"; source_type: ReportView["sourceType"]; schema_version: number; engine_version: string; created_at: string; expires_at: string; previous_report_id: string | null; input_json: Record<string, unknown>; result_json: unknown }
export const REPORT_COLUMNS = "id, kind, title, status, source_type, schema_version, engine_version, created_at, expires_at, previous_report_id, input_json, result_json";
export const toView = (r: ReportRow): ReportView => ({ id: r.id, kind: r.kind, title: r.title, status: r.status, sourceType: r.source_type, schemaVersion: r.schema_version, engineVersion: r.engine_version, createdAt: r.created_at, expiresAt: r.expires_at, previousReportId: r.previous_report_id, input: r.input_json, result: r.result_json });

type Caller = Ctx<unknown>;
/** Loads a report for its owner or token holder. Anyone else gets the same answer as for a missing report. */
export async function findReport(tx: Tx, id: string, c: Caller) {
  const r = await tx.one<ReportRow & { owner_id: string | null; anonymous_token_hash: string | null }>(`select ${REPORT_COLUMNS}, owner_id, anonymous_token_hash from public.reports where id=$1 and ${ACCESS_SQL} and expires_at > now()`, accessArgs(id, c));
  if (!r) throw new ApiError("NOT_FOUND");
  return r;
}
export const readReport = (id: string, c: Caller) => asService(async (tx) => { const r = await findReport(tx, id, c); return { ...toView(r), owned: r.owner_id !== null }; });

export async function listReports(userId: string, q: URLSearchParams) {
  const limit = Math.min(100, Math.max(1, Number(q.get("limit")) || 20)), kind = q.get("kind"), cur = /^([\d\-T:.Z]{20,30})_([0-9a-f-]{36})$/.exec(q.get("cursor") ?? "");
  if (kind && !["website", "business", "estimate", "competitor"].includes(kind)) throw new ApiError("VALIDATION", { kind: "invalid" });
  const rows = await asUser(userId, (tx) => tx.query<Pick<ReportRow, "id" | "kind" | "title" | "status" | "source_type" | "created_at" | "expires_at">>(
    `select id, kind, title, status, source_type, created_at, expires_at from public.reports where owner_id=$1 and expires_at > now() and ($2::text is null or kind=$2)
     and ($3::timestamptz is null or (date_trunc('milliseconds', created_at), id) < ($3, $4::uuid)) order by date_trunc('milliseconds', created_at) desc, id desc limit $5`, [userId, kind, cur?.[1] ?? null, cur?.[2] ?? null, limit + 1]));
  const page = rows.slice(0, limit), last = page.at(-1);
  return { items: page.map((r) => ({ id: r.id, kind: r.kind, title: r.title, status: r.status, sourceType: r.source_type, createdAt: r.created_at, expiresAt: r.expires_at })), nextCursor: rows.length > limit && last ? `${last.created_at}_${last.id}` : null };
}
export async function deleteReport(id: string, c: Caller) {
  const files = await asService(async (tx) => {
    await findReport(tx, id, c);
    const f = await tx.query<{ storage_path: string }>("select storage_path from public.report_files where report_id=$1", [id]);
    await tx.query("delete from public.reports where id=$1", [id]);
    return f.map((x) => x.storage_path);
  });
  await storage().remove(files);
}
/** Moves an anonymous report into the caller's account. The token stops working. */
export const claimReport = (id: string, c: Caller) => asService(async (tx) => {
  if (!c.anonHash) throw new ApiError("NOT_FOUND");
  const r = await tx.one("update public.reports set owner_id=$2, anonymous_token_hash=null, expires_at=now() + interval '180 days' where id=$1 and anonymous_token_hash=$3 and expires_at > now() returning id", [id, c.userId, c.anonHash]);
  if (!r) throw new ApiError("NOT_FOUND");
  await tx.query("update public.report_files set expires_at=now() + interval '180 days' where report_id=$1", [id]);
  return { id };
});
export async function insertReport(tx: Tx, c: { ownerId: string | null; anonHash: string | null }, r: { jobId?: string; previousReportId?: string | null; kind: ReportKind; schemaVersion: number; engineVersion: string; sourceType: string; status: string; title: string; input: unknown; result: unknown }) {
  const row = await tx.one<{ id: string }>(
    `insert into public.reports (job_id, owner_id, anonymous_token_hash, previous_report_id, kind, schema_version, engine_version, source_type, status, title, input_json, result_json, expires_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now() + case when $2::uuid is null then interval '24 hours' else interval '180 days' end) returning id`,
    [r.jobId ?? null, c.ownerId, c.anonHash, r.previousReportId ?? null, r.kind, r.schemaVersion, r.engineVersion, r.sourceType, r.status, r.title.slice(0, 300), JSON.stringify(r.input), JSON.stringify(r.result)]);
  return row!.id;
}
