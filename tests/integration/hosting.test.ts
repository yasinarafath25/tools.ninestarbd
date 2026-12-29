import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, expect, it } from "vitest";
import { GET as cron } from "@/app/api/cron/retention/route";
import { asService, closePool } from "@/lib/db";
import { poolOptions } from "@/lib/db/options";
import { setupSql } from "../../scripts/supabase-sql";
import { readFileSync } from "node:fs";
import { newUser } from "./helpers";
afterAll(() => closePool());

it("the Supabase setup file runs without superuser rights and leaves the same schema as the migrations", async () => {
  expect(readFileSync("docs/supabase-setup.sql", "utf8")).toBe(setupSql());
  const base = process.env.ADMIN_DATABASE_URL!, id = randomUUID().slice(0, 8), role = `owner_${id}`, db = `fresh_${id}`, admin = new pg.Client({ connectionString: base }); await admin.connect();
  await admin.query(`create role ${role} login createrole password 'local-only'`); await admin.query(`grant anon, authenticated, service_role to ${role} with admin option`); await admin.query(`create database ${db} owner ${role} template template0`);
  const at = (user: string) => { const u = new URL(base); u.username = user; u.pathname = `/${db}`; return u.toString(); }, su = new pg.Client({ connectionString: at("postgres") }); await su.connect();
  // nst_worker already exists in this test server; hosted projects create it themselves.
  await su.query(readFileSync("supabase/local/00_auth_shim.sql", "utf8")); await su.query(`alter schema public owner to ${role}; grant usage on schema auth to ${role}; grant select, references on auth.users to ${role}; grant create on database ${db} to ${role}; grant nst_worker to ${role} with admin option`);
  const owner = new pg.Client({ connectionString: at(role) }); await owner.connect(); await owner.query(setupSql());
  const shape = (c: pg.Client) => c.query("select tablename, policyname, cmd, roles::text, qual, with_check from pg_policies where schemaname='public' order by 1,2").then((r) => r.rows); expect(await shape(owner)).toEqual(await shape(admin));
  expect((await owner.query("select status, count(*)::int as n from rule_sets group by 1")).rows).toEqual([{ status: "draft", n: 3 }]); expect((await owner.query("select status, owner_approved_at from rate_cards")).rows).toEqual([{ status: "draft", owner_approved_at: null }]);
  await owner.query("begin; set local role service_role"); expect((await owner.query("select * from staff_directory()")).rows).toEqual([]); await owner.query("select * from run_retention(1,1)"); await owner.query("rollback");
  await owner.query("begin; set local role authenticated"); expect((await owner.query("select * from rate_cards")).rows).toEqual([]); await owner.query("rollback"); await owner.end(); await su.end(); await admin.end();
});
it("cleanup needs the cron secret and deletes expired reports", async () => {
  const u = await newUser(); await asService((tx) => tx.query("insert into public.reports (owner_id, kind, schema_version, engine_version, source_type, status, title, input_json, result_json, expires_at) values ($1,'website',1,'e','measured','succeeded','t','{}','{}', now() - interval '1 hour')", [u.id]));
  const { env } = await import("@/lib/env"); const ask = (h: Record<string, string>) => cron(new Request("http://localhost:3000/api/cron/retention", { headers: h })); expect((await ask({ authorization: "Bearer undefined" })).status).toBe(404); env().CRON_SECRET = "c".repeat(32);
  for (const h of [{}, { authorization: "Bearer wrong" }] as Record<string, string>[]) expect((await ask(h)).status).toBe(404); expect((await ask({ authorization: `Bearer ${"c".repeat(32)}` })).status).toBe(200); expect(await asService((tx) => tx.query("select 1 from public.reports"))).toEqual([]);
});
it("verifies the certificate of a hosted database", () => { expect(poolOptions("postgres://u:p@h:1/d?sslmode=require", "A\\nB")).toEqual({ connectionString: "postgres://u:p@h:1/d", ssl: { ca: "A\nB", rejectUnauthorized: true } }); });
it("closes scans and prints, and nothing else, when there is no worker", async () => {
  const { env } = await import("@/lib/env"), { call } = await import("./helpers"), { POST: audit } = await import("@/app/api/v1/audits/route"), { POST: compare } = await import("@/app/api/v1/competitors/route"), { POST: estimate } = await import("@/app/api/v1/estimates/route"), { POST: pdf } = await import("@/app/api/v1/reports/[id]/pdf/route"), { seedDev } = await import("../../scripts/seed-dev"); await seedDev(process.env.ADMIN_DATABASE_URL!); env().WORKER_ENABLED = false;
  try { expect((await call(audit, { body: { url: "https://example.com", locale: "en" } })).error?.code).toBe("NOT_OPEN"); expect((await call(compare, { body: { primaryUrl: "https://example.com", competitorUrls: ["https://example.org"], locale: "en" } })).error?.code).toBe("NOT_OPEN");
    const r = await call<{ id: string; accessToken: string }>(estimate, { body: { projectType: "website", features: [], platforms: ["web"], integrations: 0, extraLanguages: 0, design: "custom", complexity: "standard", maintenance: "none", currency: "BDT", locale: "en" } }); expect(r.status).toBe(201); expect((await call(pdf, { params: { id: r.data.id }, token: r.data.accessToken, body: { locale: "en" } })).error?.code).toBe("NOT_OPEN");
  } finally { env().WORKER_ENABLED = true; }
});
it("without a worker but with a Google key, the web app scans by itself, retries and notices a lost run", async () => {
  const { env } = await import("@/lib/env"), { startFixtures } = await import("../fixtures/sites"), { runInline } = await import("@/server/inline"), { readJob } = await import("@/server/jobs"), { newToken, hashToken } = await import("@/lib/security/tokens");
  const fx = await startFixtures(), was = { ...env() }, u = await newUser(); Object.assign(env(), { WORKER_ENABLED: false, PAGESPEED_API_KEY: "test-key", SCAN_FIXTURE_MAP: fx.map, WORKER_DATABASE_URL: undefined });
  const add = (kind: string, input: object) => asService(async (tx) => { const j = await tx.one<{ id: string }>("insert into public.jobs (owner_id, kind, input_json, idempotency_scope, idempotency_key, payload_hash) values ($1,$2,$3,'t',$4,'h') returning id", [u.id, kind, JSON.stringify(input), randomUUID()]); await tx.query("insert into public.job_outbox (job_id) values ($1)", [j!.id]); return j!.id; });
  const see = (id: string) => readJob(id, { user: { id: u.id, email: "" }, userId: u.id, anonHash: hashToken(newToken()), idempotency: { scope: "", key: "", hash: "" } });
  try {
    const one = await add("website_audit", { url: "http://poor.fixture.test/", locale: "en" }); await runInline(one); expect(await see(one)).toMatchObject({ status: "partial", reportId: expect.any(String) });
    const two = await add("competitor_audit", { primaryUrl: "http://good.fixture.test/", competitorUrls: ["http://norobots.fixture.test/", "http://rival.fixture.test/"], locale: "en" }); await runInline(two); const r = await see(two); expect(r.status).toBe("partial");
    const sites = await asService((tx) => tx.one<{ s: { role: string; status: string }[] }>("select result_json->'sites' as s from public.reports where id=$1", [r.reportId])); expect(sites!.s.map((x) => [x.role, x.status])).toEqual([["primary", "partial"], ["competitor", "failed"], ["competitor", "partial"]]);
    const lost = await add("website_audit", { url: "http://good.fixture.test/", locale: "en" }); await asService((tx) => tx.query("update public.jobs set status='running', heartbeat_at=now() - interval '2 minutes' where id=$1", [lost])); expect(await see(lost)).toMatchObject({ status: "failed", errorCode: "WORKER_LOST" });
  } finally { Object.assign(env(), was); await fx.stop(); }
});
