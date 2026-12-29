import type { JobKind } from "@contracts";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import type { Env } from "@/lib/env";
import { log } from "@/lib/log";
import { tx } from "../db";

/** Scans take minutes and prints take seconds, so each has its own lane and neither waits for the other. */
export type Lane = "scan" | "print";
export const LANES: Record<Lane, JobKind[]> = { scan: ["website_audit", "competitor_audit"], print: ["report_pdf", "revision_pdf"] };
const laneOf = (kind: JobKind): Lane => (LANES.scan.includes(kind) ? "scan" : "print");
/** Delivers job ids to workers, at least once. The database claim makes duplicates harmless. */
export interface Transport {
  publish(jobId: string, attempt: number, kind: JobKind): Promise<void>;
  consume(lane: Lane, handler: (jobId: string) => Promise<void>, concurrency: number): void;
  close(): Promise<void>;
}
/** Uses the outbox itself as the queue. Needs no other service. */
export function postgresTransport(pollMs = 400): Transport {
  let open = true; const running: Promise<void>[] = [];
  return {
    async publish() { /* `dispatched_at` makes the row visible to consumers. */ },
    consume(lane, handler, concurrency) {
      const active = new Map<string, Promise<void>>();
      running.push((async () => {
        while (open) {
          const free = concurrency - active.size;
          const rows = free <= 0 ? [] : await tx((t) => t.query<{ id: string }>(
            "select j.id from public.jobs j join public.job_outbox o on o.job_id=j.id where j.status='queued' and o.dispatched_at is not null and j.kind = any($3) and j.id <> all($2::uuid[]) order by j.created_at limit $1", [free, [...active.keys()], LANES[lane]]))
            .catch((e) => { log.error("queue.poll", e); return []; });
          for (const { id } of rows) active.set(id, handler(id).catch((e) => log.error("queue.handler", e, { jobId: id })).finally(() => active.delete(id)));
          if (!rows.length) await new Promise((r) => setTimeout(r, pollMs));
        }
        await Promise.allSettled(active.values());
      })());
    },
    async close() { open = false; await Promise.all(running); },
  };
}
export function bullTransport(url: string): Transport {
  const connection = new Redis(url, { maxRetriesPerRequest: null });
  const queues = { scan: new Queue("nst-scan", { connection }), print: new Queue("nst-print", { connection }) }, workers: Worker[] = [];
  return {
    // The id is deterministic, so publishing the same attempt twice creates one queue entry.
    async publish(jobId, attempt, kind) { await queues[laneOf(kind)].add("run", { jobId }, { jobId: `${jobId}-${attempt}`, removeOnComplete: 1000, removeOnFail: 1000 }); },
    consume(lane, handler, concurrency) { const worker = new Worker<{ jobId: string }>(`nst-${lane}`, (j) => handler(j.data.jobId), { connection, concurrency }); worker.on("error", (e) => log.error("queue.worker", e)); workers.push(worker); },
    async close() { await Promise.all(workers.map((w) => w.close())); await Promise.all(Object.values(queues).map((q) => q.close())); connection.disconnect(); },
  };
}
export const createTransport = (e: Env) => (e.QUEUE_DRIVER === "bullmq" ? bullTransport(e.REDIS_URL!) : postgresTransport());

/** Moves committed outbox rows to the transport. A crash between the two steps only causes a duplicate delivery. */
export const dispatch = (transport: Transport) => tx(async (t) => {
  const rows = await t.query<{ id: number; job_id: string; attempts: number; kind: JobKind }>("select o.id, o.job_id, o.attempts, j.kind from public.job_outbox o join public.jobs j on j.id=o.job_id where o.dispatched_at is null and o.not_before <= now() order by o.id limit 50 for update of o skip locked");
  for (const r of rows) await transport.publish(r.job_id, r.attempts, r.kind);
  if (rows.length) await t.query("update public.job_outbox set dispatched_at=now(), attempts=attempts+1 where id = any($1::bigint[])", [rows.map((r) => r.id)]);
  return rows.length;
});
