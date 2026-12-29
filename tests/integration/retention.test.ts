import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { closePool } from "@/lib/db";
import { storage } from "@/lib/storage";
import { closeWorkerPool } from "@worker/db";
import { runRetention } from "@worker/retention";
import { newUser } from "./helpers";

const db = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL }); beforeAll(() => db.connect().then(() => undefined)); afterAll(async () => { await closePool(); await closeWorkerPool(); await db.end(); });
const file = async () => { const k = `${randomUUID()}.pdf`; await storage().put(k, Buffer.from("%PDF-")); return k; };
async function report(owner: string, age: string, path?: string) { const id = randomUUID(); await db.query("insert into reports (id, owner_id, kind, schema_version, engine_version, source_type, status, title, input_json, result_json, expires_at) values ($1,$2,'website',1,'e','measured','succeeded','t','{}','{}', now() + $3::interval)", [id, owner, age]); if (path) await db.query("insert into report_files (report_id, locale, storage_path, byte_size, expires_at) values ($1,'en',$2,5, now() + $3::interval)", [id, path, age]); return id; }
const n = async (t: string) => (await db.query(`select 1 from ${t}`)).rowCount;
it("deletes what has expired, keeps the rest, and never strands a file (N06, S09)", async () => {
  const u = await newUser(), oldFile = await file(), liveFile = await file(), orphan = await file(); await report(u.id, "-1 hour", oldFile); const live = await report(u.id, "1 day", liveFile);
  const lead = (age: string) => db.query("insert into leads (contact_name, email, consent_at, consent_version, updated_at) values ('n','a@b.c',now(),'v', now() - $1::interval)", [age]); await lead("366 days"); await lead("364 days");
  await db.query("insert into audit_events (action, target_type, created_at) values ('a','t', now() - interval '31 days'),('b','t', now())"); await db.query("insert into rate_limits values ('b', now() - interval '2 hours', 1, now() - interval '1 hour')"); await db.query("insert into idempotency_keys (scope, key, payload_hash, created_at) values ('s','k','h', now() - interval '25 hours')");
  await db.query("insert into jobs (owner_id, kind, status, input_json, idempotency_scope, idempotency_key, payload_hash, expires_at) values ($1,'website_audit','succeeded','{}','s','1','h', now() - interval '1 hour'),($1,'website_audit','running','{}','s','2','h', now() - interval '1 hour')", [u.id]);
  await runRetention(); expect((await db.query("select id from reports")).rows).toEqual([{ id: live }]); expect((await db.query("select action from audit_events")).rows).toEqual([{ action: "b" }]);
  for (const [t, c] of [["leads", 1], ["rate_limits", 0], ["idempotency_keys", 0], ["jobs", 1]] as const) expect(await n(t), t).toBe(c);
  expect((await storage().list()).sort()).toEqual([liveFile, orphan].sort()); await runRetention(); expect(await storage().list()).toEqual([liveFile]);
});
it("removes stored PDFs after an account is deleted", async () => { const u = await newUser(), k = await file(); await report(u.id, "1 day", k); await db.query("delete from auth.users where id=$1", [u.id]); await runRetention(); await runRetention(); expect(await storage().list()).not.toContain(k); });
