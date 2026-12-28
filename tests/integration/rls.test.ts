import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asService, asUser, closePool } from "@/lib/db";

const admin = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL });
const worker = new pg.Client({ connectionString: process.env.WORKER_DATABASE_URL });
const A = randomUUID(), B = randomUUID(), STAFF = randomUUID(), SUPPORT = randomUUID();
const report = randomUUID(), client = randomUUID(), proposal = randomUUID(), draft = randomUUID(), published = randomUUID();
const denied = { code: "42501" }, blocked = { code: "23514" };

beforeAll(async () => {
  await admin.connect(); await worker.connect();
  for (const id of [A, B, STAFF, SUPPORT]) await admin.query("insert into auth.users (id,email,encrypted_password) values ($1,$2,'x')", [id, `${id}@example.test`]);
  await admin.query("insert into staff_members (user_id, role) values ($1,'admin'),($2,'support')", [STAFF, SUPPORT]);
  await admin.query(`insert into reports (id, owner_id, kind, schema_version, engine_version, source_type, status, title, input_json, result_json, expires_at)
    values ($1,$2,'business',1,'t','self_reported','succeeded','t','{}','{}', now() + interval '1 day')`, [report, A]);
  await admin.query("insert into clients (id, owner_id, name) values ($1,$2,'c')", [client, A]);
  await admin.query("insert into proposals (id, owner_id, client_id, title) values ($1,$2,$3,'p')", [proposal, A, client]);
  await admin.query("insert into proposal_revisions (id, proposal_id, revision_no, state, content_json, currency, published_at) values ($1,$2,1,'published','{}','USD',now())", [published, proposal]);
  await admin.query("insert into proposal_revisions (id, proposal_id, revision_no, content_json, currency) values ($1,$2,2,'{}','USD')", [draft, proposal]);
});
afterAll(async () => { await closePool(); await admin.end(); await worker.end(); });

describe("row level security", () => {
  it("is enabled on every public table", async () => {
    const r = await admin.query("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity");
    expect(r.rows).toEqual([]);
  });
  it("gives anon no table access at all", async () => {
    const r = await admin.query("select table_name from information_schema.role_table_grants where grantee='anon' and table_schema='public'");
    expect(r.rows).toEqual([]);
  });
  it.each(["reports", "clients", "proposals", "proposal_revisions"])("isolates %s between two users", async (t) => {
    expect((await asUser(A, (tx) => tx.query(`select id from public.${t}`))).length).toBeGreaterThan(0);
    expect(await asUser(B, (tx) => tx.query(`select id from public.${t}`))).toEqual([]);
  });
  it("stops user B from changing or deleting user A's rows", async () => {
    const n = await asUser(B, async (tx) => [
      await tx.query("update public.clients set name='x' where id=$1 returning id", [client]),
      await tx.query("delete from public.reports where id=$1 returning id", [report]),
      await tx.query("update public.proposal_revisions set content_json='{}' where id=$1 returning id", [draft])]);
    expect(n).toEqual([[], [], []]);
  });
  it("stops creating rows for someone else or attaching someone else's client", async () => {
    await expect(asUser(B, (tx) => tx.query("insert into public.clients (owner_id,name) values ($1,'x')", [A]))).rejects.toMatchObject(denied);
    await expect(asUser(B, (tx) => tx.query("insert into public.proposals (owner_id,client_id,title) values ($1,$2,'x')", [B, client]))).rejects.toMatchObject({ code: "23503" });
  });
  it("blocks role escalation", async () => {
    await expect(asUser(A, (tx) => tx.query("insert into public.staff_members (user_id, role) values ($1,'admin')", [A]))).rejects.toMatchObject(denied);
    await expect(asUser(SUPPORT, (tx) => tx.query("update public.staff_members set role='admin' where user_id=$1", [SUPPORT]))).rejects.toMatchObject(denied);
  });
  it("hides token hashes and service tables from owners", async () => {
    for (const sql of ["select anonymous_token_hash from public.reports", "select token_hash from public.share_links", "select * from public.job_outbox", "select * from public.idempotency_keys", "select * from public.scan_cache", "select * from public.rate_limits"])
      await expect(asUser(A, (tx) => tx.query(sql))).rejects.toMatchObject(denied);
  });
  it("lets owners edit drafts but not totals, state or published revisions", async () => {
    expect(await asUser(A, (tx) => tx.query("update public.proposal_revisions set content_json='{\"a\":1}' where id=$1 returning id", [draft]))).toHaveLength(1);
    await expect(asUser(A, (tx) => tx.query("update public.proposal_revisions set total_minor=1 where id=$1", [draft]))).rejects.toMatchObject(denied);
    await expect(asUser(A, (tx) => tx.query("update public.proposal_revisions set state='published' where id=$1", [draft]))).rejects.toMatchObject(denied);
    expect(await asUser(A, (tx) => tx.query("update public.proposal_revisions set content_json='{}' where id=$1 returning id", [published]))).toEqual([]);
  });
  it("keeps reports and published revisions immutable even for the service role", async () => {
    await expect(asService((tx) => tx.query("update public.reports set result_json='{\"x\":1}' where id=$1", [report]))).rejects.toMatchObject(blocked);
    await expect(asService((tx) => tx.query("update public.proposal_revisions set total_minor=9 where id=$1", [published]))).rejects.toMatchObject(blocked);
  });
  it("shows staff leads by role and assignment, and never private reports", async () => {
    await admin.query("insert into leads (contact_name,email,consent_at,consent_version,assigned_to) values ('n','a@b.c',now(),'v',$1),('n','a@b.c',now(),'v',null)", [STAFF]);
    expect(await asUser(STAFF, (tx) => tx.query("select id from public.leads"))).toHaveLength(2);
    expect(await asUser(SUPPORT, (tx) => tx.query("select id from public.leads"))).toHaveLength(1);
    expect(await asUser(A, (tx) => tx.query("select id from public.leads"))).toEqual([]);
    expect(await asUser(STAFF, (tx) => tx.query("select id from public.reports"))).toEqual([]);
  });
  it("lets only admins write configuration, and freezes it once published", async () => {
    const add = (u: string, v: string) => asUser(u, (tx) => tx.one<{ id: string }>("insert into public.rule_sets (kind,version,config_json) values ('proposal_template',$1,'{}') returning id", [v]));
    await expect(add(A, "x")).rejects.toMatchObject(denied);
    await expect(add(SUPPORT, "x")).rejects.toMatchObject(denied);
    const r = await add(STAFF, "v1");
    await asUser(STAFF, (tx) => tx.query("update public.rule_sets set status='published' where id=$1", [r!.id]));
    await expect(asUser(STAFF, (tx) => tx.query("update public.rule_sets set config_json='{\"a\":1}' where id=$1", [r!.id]))).rejects.toMatchObject(blocked);
  });
  it("limits the worker identity to job tables", async () => {
    for (const t of ["leads", "share_links", "staff_members", "profiles", "acceptance_events"]) await expect(worker.query(`select * from ${t}`)).rejects.toMatchObject(denied);
    await expect(worker.query("select email from clients")).rejects.toMatchObject(denied);
    await expect(worker.query("delete from reports")).rejects.toMatchObject(denied);
    await expect(worker.query("select * from auth.users")).rejects.toMatchObject(denied);
  });
});
describe("rate_limit_hit", () => {
  it("never exceeds the limit under concurrency and does not charge rejected calls", async () => {
    const hit = (cost: number) => asService((tx) => tx.one<{ allowed: boolean }>("select * from public.rate_limit_hit('t',3600,10,$1)", [cost]));
    const all = await Promise.all(Array.from({ length: 9 }, () => hit(3)));
    expect(all.filter((r) => r!.allowed)).toHaveLength(3);
    expect((await hit(1))!.allowed).toBe(true);
    expect((await hit(1))!.allowed).toBe(false);
  });
});
