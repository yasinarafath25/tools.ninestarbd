import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import type { Env } from "@/lib/env";
import { log } from "@/lib/log";
import { tx } from "../db";

/** Delivers job ids to workers, at least once. The database claim makes duplicates harmless. */
export interface Transport {
  publish(jobId: string, attempt: number): Promise<void>;
  consume(handler: (jobId: string) => Promise<void>, concurrency: number): void;
  close(): Promise<void>;
}
/** Uses the outbox itself as the queue. Needs no other service. */
export function postgresTransport(pollMs = 400): Transport {
  let open = true; const active = new Map<string, Promise<void>>(); let loop: Promise<void> | undefined;
  return {
    async publish() { /* `dispatched_at` makes the row visible to consumers. */ },
    consume(handler, concurrency) {
      loop = (async () => {
        while (open) {
          const free = concurrency - active.size;
          const rows = free <= 0 ? [] : await tx((t) => t.query<{ id: string }>(
            "select j.id from public.jobs j join public.job_outbox o on o.job_id=j.id where j.status='queued' and o.dispatched_at is not null and j.id <> all($2::uuid[]) order by j.created_at limit $1", [free, [...active.keys()]]))
            .catch((e) => { log.error("queue.poll", e); return []; });
          for (const { id } of rows) active.set(id, handler(id).catch((e) => log.error("queue.handler", e, { jobId: id })).finally(() => active.delete(id)));
          if (!rows.length) await new Promise((r) => setTimeout(r, pollMs));
        }
      })();
    },
    async close() { open = false; await loop; await Promise.allSettled(active.values()); },
  };
}
export function bullTransport(url: string): Transport {
  const connection = new Redis(url, { maxRetriesPerRequest: null });
  const queue = new Queue("nst-jobs", { connection }); let worker: Worker | undefined;
  return {
    // The id is deterministic, so publishing the same attempt twice creates one queue entry.
    async publish(jobId, attempt) { await queue.add("run", { jobId }, { jobId: `${jobId}-${attempt}`, removeOnComplete: 1000, removeOnFail: 1000 }); },
    consume(handler, concurrency) { worker = new Worker<{ jobId: string }>("nst-jobs", (j) => handler(j.data.jobId), { connection, concurrency }); worker.on("error", (e) => log.error("queue.worker", e)); },
    async close() { await worker?.close(); await queue.close(); connection.disconnect(); },
  };
}
export const createTransport = (e: Env) => (e.QUEUE_DRIVER === "bullmq" ? bullTransport(e.REDIS_URL!) : postgresTransport());

/** Moves committed outbox rows to the transport. A crash between the two steps only causes a duplicate delivery. */
export const dispatch = (transport: Transport) => tx(async (t) => {
  const rows = await t.query<{ id: number; job_id: string; attempts: number }>("select id, job_id, attempts from public.job_outbox where dispatched_at is null and not_before <= now() order by id limit 50 for update skip locked");
  for (const r of rows) await transport.publish(r.job_id, r.attempts);
  if (rows.length) await t.query("update public.job_outbox set dispatched_at=now(), attempts=attempts+1 where id = any($1::bigint[])", [rows.map((r) => r.id)]);
  return rows.length;
});
