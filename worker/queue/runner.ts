import type { JobKind } from "@contracts";
import type { Tx } from "@/lib/db";
import { log } from "@/lib/log";
import { claim, finish, heartbeat, type Job, JobError, retryLater, TransientError } from "./jobs";

export interface Outcome { status: "succeeded" | "partial"; save(t: Tx): Promise<void> }
export interface Handler { deadlineMs(job: Job): number; run(job: Job, ctx: { signal: AbortSignal; progress(p: unknown): void }): Promise<Outcome> }
export type Handlers = Partial<Record<JobKind, Handler>>;

export async function runJob(id: string, handlers: Handlers, beatMs = 1500) {
  const job = await claim(id);
  if (!job) return;
  const handler = handlers[job.kind], ctl = new AbortController(), started = Date.now();
  let progress: unknown, lost = false;
  const beat = setInterval(() => {
    const p = progress; progress = undefined;
    heartbeat(job, p).then((mine) => { if (!mine) { lost = true; ctl.abort(new JobError("CANCELED")); } }).catch((e) => log.error("job.heartbeat", e, { jobId: id }));
  }, beatMs);
  let timer: NodeJS.Timeout | undefined;
  try {
    if (!handler) throw new JobError("UNSUPPORTED");
    const stopped = new Promise<never>((_, reject) => ctl.signal.addEventListener("abort", () => reject(ctl.signal.reason), { once: true }));
    timer = setTimeout(() => ctl.abort(new JobError("TIMEOUT")), handler.deadlineMs(job));
    const out = await Promise.race([handler.run(job, { signal: ctl.signal, progress: (p) => { progress = p; } }), stopped]);
    await finish(job, out.status, null, out.save);
  } catch (e) {
    if (!lost) {
      if (e instanceof TransientError) await retryLater(job, e.code);
      else { if (!(e instanceof JobError)) log.error("job.crashed", e, { jobId: id }); await finish(job, "failed", e instanceof JobError ? e.code : "INTERNAL"); }
    }
    ctl.abort(e);
  } finally {
    clearInterval(beat); clearTimeout(timer);
    log.info("job.done", { jobId: id, kind: job.kind, attempt: job.attempts, ms: Date.now() - started, lost });
  }
}
