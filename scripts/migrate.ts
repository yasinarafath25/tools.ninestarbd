import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";

/** Applies new files from supabase/migrations in order, one transaction each. `shim` is for local databases only. */
export async function migrate(url: string, opts: { shim: boolean }) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    if (opts.shim) await c.query(readFileSync("supabase/local/00_auth_shim.sql", "utf8"));
    await c.query("create schema if not exists nst_meta");
    await c.query("create table if not exists nst_meta.migrations (name text primary key, applied_at timestamptz not null default now())");
    const done = new Set((await c.query("select name from nst_meta.migrations")).rows.map((r) => r.name));
    const applied: string[] = [];
    for (const name of readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(name)) continue;
      await c.query("begin");
      try {
        await c.query(readFileSync(path.join("supabase/migrations", name), "utf8"));
        await c.query("insert into nst_meta.migrations (name) values ($1)", [name]);
        await c.query("commit");
      } catch (e) { await c.query("rollback"); throw new Error(`${name}: ${(e as Error).message}`); }
      applied.push(name);
    }
    return applied;
  } finally { await c.end(); }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const url = process.env.ADMIN_DATABASE_URL;
  if (!url) throw new Error("ADMIN_DATABASE_URL is required");
  console.log("applied:", await migrate(url, { shim: process.argv.includes("--local") }));
}
