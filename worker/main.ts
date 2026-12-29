import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { closeWorkerPool } from "./db";
import { handlers, shutdownHandlers } from "./handlers";
import { reconcile } from "./queue/jobs";
import { runJob } from "./queue/runner";
import { createTransport, dispatch } from "./queue/transport";
import { runRetention } from "./retention";

const e = env();
if (!e.WORKER_DATABASE_URL) throw new Error("Invalid environment: WORKER_DATABASE_URL is required by the worker");
const transport = createTransport(e);
transport.consume("scan", (id) => runJob(id, handlers), e.SCAN_CONCURRENCY);
transport.consume("print", (id) => runJob(id, handlers), 1);
/** Runs `fn` forever, one run at a time. */
function every(ms: number, name: string, fn: () => Promise<unknown>) {
  let stop = false, t: NodeJS.Timeout;
  const go = async () => { await fn().catch((x) => log.error(name, x)); if (!stop) t = setTimeout(go, ms); };
  void go();
  return () => { stop = true; clearTimeout(t); };
}
const stops = [every(300, "worker.dispatch", () => dispatch(transport)), every(10_000, "worker.reconcile", async () => { const r = await reconcile(); if (r.failed || r.requeued || r.redelivered) log.warn("worker.reconciled", r); }), every(3_600_000, "worker.retention", runRetention)];
log.info("worker.ready", { queue: e.QUEUE_DRIVER });
let closing = false;
async function close() {
  if (closing) return; closing = true;
  stops.forEach((s) => s());
  await Promise.race([transport.close(), new Promise((r) => setTimeout(r, 20_000))]);
  await shutdownHandlers(); await closeWorkerPool(); process.exit(0);
}
process.on("SIGTERM", close); process.on("SIGINT", close); process.on("message", (m) => { if (m === "stop") void close(); });
