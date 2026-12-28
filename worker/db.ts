import pg from "pg";
import "@/lib/db"; // registers type parsers
import { type Tx, wrap } from "@/lib/db";
import { env } from "@/lib/env";

let pool: pg.Pool | undefined;
const get = () => (pool ??= new pg.Pool({ connectionString: env().WORKER_DATABASE_URL, max: 8, connectionTimeoutMillis: 5000, statement_timeout: 15_000 }));
/** Transaction under the dedicated worker identity. */
export async function tx<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
  const c = await get().connect();
  try { await c.query("begin"); const r = await fn(wrap(c)); await c.query("commit"); return r; }
  catch (e) { await c.query("rollback").catch(() => undefined); throw e; } finally { c.release(); }
}
export const closeWorkerPool = async () => { await pool?.end(); pool = undefined; };
