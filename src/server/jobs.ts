import type { JobKind } from "@contracts";
import type { Tx } from "@/lib/db";
import { asService } from "@/lib/db";
import { env } from "@/lib/env";
import { anonymousToken, hashToken, signFile } from "@/lib/security/tokens";
import { ApiError } from "./errors";
import type { Ctx } from "./handler";

export interface JobView { id: string; kind: JobKind; status: string; progress: unknown; errorCode: string | null; reportId: string | null; fileUrl: string | null }
type Caller = Pick<Ctx<unknown>, "user" | "userId" | "anonHash" | "idempotency">;

/** Stores the job and its outbox row together. Repeating the request returns the first job and consumes no quota. */
export async function createJob(tx: Tx, c: Caller, kind: JobKind, input: unknown, beforeCreate: () => Promise<void>, principal?: { ownerId: string | null; anonHash: string | null }) {
  const { scope, key, hash } = c.idempotency;
  // An authorized caller acts on an existing report with its own principal; otherwise a new anonymous token is issued.
  const token = principal || c.user ? null : anonymousToken(scope, key, hash);
  const owner = principal ? principal.ownerId : c.user?.id ?? null, anon = principal ? principal.anonHash : token && hashToken(token);
  await tx.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`${scope}:${key}`]);
  const old = await tx.one<{ id: string; payload_hash: string }>("select id, payload_hash from public.jobs where idempotency_scope=$1 and idempotency_key=$2", [scope, key]);
  if (old) { if (old.payload_hash !== hash) throw new ApiError("IDEMPOTENCY_MISMATCH"); return { jobId: old.id, accessToken: token }; }
  await beforeCreate();
  const j = await tx.one<{ id: string }>(
    `insert into public.jobs (owner_id, anonymous_token_hash, kind, input_json, idempotency_scope, idempotency_key, payload_hash, expires_at)
     values ($1,$2,$3,$4,$5,$6,$7, now() + interval '24 hours') returning id`, [owner, anon, kind, JSON.stringify(input), scope, key, hash]);
  await tx.query("insert into public.job_outbox (job_id) values ($1)", [j!.id]);
  return { jobId: j!.id, accessToken: token };
}

const ACCESS = "((owner_id is not null and owner_id = $2) or (anonymous_token_hash is not null and anonymous_token_hash = $3))";
export const accessArgs = (id: string, c: Caller) => [id, c.user?.id ?? null, c.anonHash];
export const ACCESS_SQL = ACCESS;

export const readJob = (id: string, c: Caller) => asService(async (tx): Promise<JobView> => {
  // Without a worker nobody else would notice that the function running this job was cut off.
  if (!env().WORKER_ENABLED) await tx.query("update public.jobs set status='failed', error_code='WORKER_LOST', finished_at=now() where id=$1 and ((status='running' and heartbeat_at < now() - interval '45 seconds') or (status='queued' and updated_at < now() - interval '60 seconds'))", [id]);
  const j = await tx.one<{ id: string; kind: JobKind; status: string; progress_json: { fileId?: string }; error_code: string | null; report_id: string | null }>(
    `select j.id, j.kind, j.status, j.progress_json, j.error_code, (select r.id from public.reports r where r.job_id=j.id) as report_id from public.jobs j where j.id=$1 and ${ACCESS}`, accessArgs(id, c));
  if (!j) throw new ApiError("NOT_FOUND");
  const fileId = j.status === "succeeded" ? j.progress_json.fileId : undefined;
  return { id: j.id, kind: j.kind, status: j.status, progress: j.progress_json, errorCode: j.error_code, reportId: j.report_id, fileUrl: fileId ? signFile(fileId) : null };
});
export const cancelJob = (id: string, c: Caller) => asService(async (tx) => {
  const j = await tx.one<{ status: string }>(`select status from public.jobs where id=$1 and ${ACCESS} for update`, accessArgs(id, c));
  if (!j) throw new ApiError("NOT_FOUND");
  if (j.status === "queued" || j.status === "running") { await tx.query("update public.jobs set status='canceled', finished_at=now() where id=$1", [id]); return { status: "canceled" }; }
  return { status: j.status };
});
