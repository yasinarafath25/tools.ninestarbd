import pg from "pg";
import "@/lib/db"; // registers type parsers
import { asService, type Tx, wrap } from "@/lib/db";
import { poolOptions, TIMEOUTS } from "@/lib/db/options";
import { env } from "@/lib/env";

let pool: pg.Pool | undefined;
const get = () => (pool ??= new pg.Pool({ ...poolOptions(env().WORKER_DATABASE_URL, env().DATABASE_CA_CERT), max: 8, connectionTimeoutMillis: 5000 }));
/** Transaction under the dedicated worker identity, or under the service role when the web app runs the job itself. */
export async function tx<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
  if (!env().WORKER_DATABASE_URL) return asService(fn);
  const c = await get().connect();
  try { await c.query("begin"); await c.query(TIMEOUTS); const r = await fn(wrap(c)); await c.query("commit"); return r; }
  catch (e) { await c.query("rollback").catch(() => undefined); throw e; } finally { c.release(); }
}
export const closeWorkerPool = async () => { await pool?.end(); pool = undefined; };
