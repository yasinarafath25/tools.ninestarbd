import pg from "pg";
import { env } from "@/lib/env";
import { poolOptions, TIMEOUTS } from "./options";

pg.types.setTypeParser(pg.types.builtins.INT8, (v) => {
  const n = Number(v);
  if (!Number.isSafeInteger(n)) throw new Error("bigint out of range");
  return n;
});
pg.types.setTypeParser(pg.types.builtins.TIMESTAMPTZ, (v) => new Date(v).toISOString());

type Row = Record<string, unknown>;
export interface Tx {
  query<T extends object = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  one<T extends object = Row>(sql: string, params?: unknown[]): Promise<T | null>;
}
const g = globalThis as unknown as { nstPool?: pg.Pool };
const pool = () => (g.nstPool ??= new pg.Pool({ ...poolOptions(env().DATABASE_URL, env().DATABASE_CA_CERT), max: 5, connectionTimeoutMillis: 5000 }));

export const wrap = (c: pg.ClientBase): Tx => ({
  query: async <T extends object>(sql: string, params?: unknown[]) => (await c.query(sql, params)).rows as T[],
  one: async <T extends object>(sql: string, params?: unknown[]) => ((await c.query(sql, params)).rows[0] as T) ?? null,
});

async function run<T>(role: "authenticated" | "service_role", userId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("begin");
    await c.query(TIMEOUTS);
    await c.query(`set local role ${role}`);
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(userId ? { sub: userId, role } : { role })]);
    const out = await fn(wrap(c));
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally { c.release(); }
}
/** Runs as the signed-in user. Row level security applies to every statement. */
export const asUser = <T>(userId: string, fn: (tx: Tx) => Promise<T>) => run("authenticated", userId, fn);
/** Bypasses RLS. The caller must have verified access first. */
export const asService = <T>(fn: (tx: Tx) => Promise<T>) => run("service_role", null, fn);
export const closePool = async () => { await g.nstPool?.end(); g.nstPool = undefined; };
