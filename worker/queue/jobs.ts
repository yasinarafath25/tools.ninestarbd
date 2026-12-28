import type { JobKind } from "@contracts";
import type { Tx } from "@/lib/db";
import { tx } from "../db";

export const MAX_ATTEMPTS = 3;
export const STALE_SECONDS = 30;
export interface Job {
  id: string; kind: JobKind; owner_id: string | null; anonymous_token_hash: string | null;
  input_json: Record<string, unknown>; attempts: number;
}
/** The provider or network may recover: worth another attempt. */
export class TransientError extends Error { constructor(readonly code: string) { super(code); } }
/** The job can never succeed as asked. */
export class JobError extends Error { constructor(readonly code: string) { super(code); } }

/** Only one worker can win the claim. `attempts` doubles as a fencing token for every later write. */
export const claim = (id: string) => tx((t) => t.one<Job>(
  `update public.jobs set status='running', attempts=attempts+1, heartbeat_at=now() where id=$1 and status='queued' and attempts < $2
   returning id, kind, owner_id, anonymous_token_hash, input_json, attempts`, [id, MAX_ATTEMPTS]));

/** Returns false once the job was canceled or taken over. */
export const heartbeat = (j: Job, progress?: unknown) => tx(async (t) => !!(await t.one(
  "update public.jobs set heartbeat_at=now(), progress_json=coalesce($3::jsonb, progress_json) where id=$1 and attempts=$2 and status='running' returning id",
  [j.id, j.attempts, progress === undefined ? null : JSON.stringify(progress)])));

/** Writes the terminal state and the results in one transaction; discards both if the job is no longer ours. */
export const finish = (j: Job, status: "succeeded" | "partial" | "failed", errorCode: string | null, save?: (t: Tx) => Promise<void>) => tx(async (t) => {
  const mine = await t.one("update public.jobs set status=$3, error_code=$4, finished_at=now() where id=$1 and attempts=$2 and status='running' returning id", [j.id, j.attempts, status, errorCode]);
  if (!mine) return false;
  await save?.(t);
  return true;
});

export const retryLater = (j: Job, code: string) => tx(async (t) => {
  if (j.attempts >= MAX_ATTEMPTS) { await t.query("update public.jobs set status='failed', error_code=$3, finished_at=now() where id=$1 and attempts=$2 and status='running'", [j.id, j.attempts, code]); return; }
  const mine = await t.one("update public.jobs set status='queued', error_code=$3 where id=$1 and attempts=$2 and status='running' returning id", [j.id, j.attempts, code]);
  if (mine) await t.query("update public.job_outbox set dispatched_at=null, not_before=now() + make_interval(secs => $2) where job_id=$1", [j.id, 2 ** j.attempts]);
});

/** Recovers jobs whose worker died, and deliveries that were lost between the outbox and the queue. */
export const reconcile = () => tx(async (t) => {
  const failed = await t.query("update public.jobs set status='failed', error_code='WORKER_LOST', finished_at=now() where status='running' and heartbeat_at < now() - make_interval(secs => $1) and attempts >= $2 returning id", [STALE_SECONDS, MAX_ATTEMPTS]);
  const requeued = await t.query<{ id: string }>("update public.jobs set status='queued' where status='running' and heartbeat_at < now() - make_interval(secs => $1) returning id", [STALE_SECONDS]);
  const lost = await t.query<{ id: string }>("select j.id from public.jobs j join public.job_outbox o on o.job_id=j.id where j.status='queued' and o.dispatched_at < now() - interval '10 minutes'");
  const ids = [...requeued, ...lost].map((r) => r.id);
  if (ids.length) await t.query("update public.job_outbox set dispatched_at=null where job_id = any($1::uuid[])", [ids]);
  return { failed: failed.length, requeued: requeued.length, redelivered: lost.length };
});
