import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { DELETE as deleteMe, GET as me } from "@/app/api/v1/me/route";
import { POST as signIn } from "@/app/api/v1/auth/sign-in/route";
import { POST as signOut } from "@/app/api/v1/auth/sign-out/route";
import { POST as signUp } from "@/app/api/v1/auth/sign-up/route";
import { GET as getJob } from "@/app/api/v1/jobs/[id]/route";
import { POST as cancel } from "@/app/api/v1/jobs/[id]/cancel/route";
import { asService, closePool } from "@/lib/db";
import { closeWorkerPool } from "@worker/db";
import { claim, finish, JobError, reconcile, TransientError } from "@worker/queue/jobs";
import { type Handlers, runJob } from "@worker/queue/runner";
import { dispatch, postgresTransport } from "@worker/queue/transport";
import { accepted, consume, route } from "@/server/handler";
import { createJob } from "@/server/jobs";
import { call, newUser } from "./helpers";

const admin = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL });
beforeAll(() => admin.connect().then(() => undefined));
beforeEach(async () => { await admin.query("delete from jobs; delete from rate_limits"); });
afterAll(async () => { await closePool(); await closeWorkerPool(); await admin.end(); });

const start = route({ auth: "optional", idempotent: true, body: z.strictObject({ n: z.number() }) }, async (c) =>
  accepted(await asService((tx) => createJob(tx, c, "website_audit", c.body, () => consume(tx, `t:${c.ip}`, 2, 3600)))));
type Started = { jobId: string; accessToken: string };
const state = async (id: string) => (await admin.query("select status, attempts, error_code from jobs where id=$1", [id])).rows[0];
const ok: Handlers = { website_audit: { deadlineMs: () => 5000, run: async () => ({ status: "succeeded", save: async () => undefined }) } };
const failing = (e: () => Error): Handlers => ({ website_audit: { deadlineMs: () => 5000, run: async () => { throw e(); } } });
const hang = (deadline: number): Handlers => ({ website_audit: { deadlineMs: () => deadline, run: () => new Promise(() => undefined) } });

describe("sessions", () => {
  it("signs up, signs in, reads the profile and signs out", async () => {
    const body = { email: "Person@Example.test", password: "a long password" };
    expect((await call(signUp, { body })).status).toBe(201);
    expect((await call(signUp, { body })).error?.code).toBe("EMAIL_TAKEN");
    expect((await call(signIn, { body: { ...body, password: "wrong password" } })).error?.code).toBe("INVALID_CREDENTIALS");
    expect((await call(signIn, { body: { ...body, email: "nobody@example.test" } })).error?.code).toBe("INVALID_CREDENTIALS");
    const r = await call(signIn, { body }), set = r.res.headers.get("set-cookie")!;
    expect(set).toMatch(/HttpOnly/i); expect(set).toMatch(/SameSite=lax/i);
    const cookie = set.split(";")[0]!;
    expect((await call<{ user: { email: string } }>(me, { cookie })).data.user.email).toBe("person@example.test");
    await call(signOut, { cookie, body: {} });
    expect((await call<{ user: null }>(me, { cookie })).data.user).toBeNull();
  });
  it("limits password guesses per account", async () => {
    const body = { email: "target@example.test", password: "guess guess guess" };
    for (let i = 0; i < 10; i++) expect((await call(signIn, { body })).status).toBe(401);
    const r = await call(signIn, { body });
    expect(r.status).toBe(429); expect(r.res.headers.get("retry-after")).toMatch(/^\d+$/);
  });
  it("deletes an account only with its password, together with its data", async () => {
    const u = await newUser();
    const client = (await admin.query("insert into clients (owner_id,name) values ($1,'c') returning id", [u.id])).rows[0].id;
    await admin.query("insert into proposals (owner_id,client_id,title) values ($1,$2,'p')", [u.id, client]);
    expect((await call(deleteMe, { method: "DELETE", cookie: u.cookie, body: { password: "nope", confirm: true } })).status).toBe(401);
    expect((await call(deleteMe, { method: "DELETE", cookie: u.cookie, body: { password: u.password, confirm: true } })).status).toBe(200);
    expect((await admin.query("select 1 from clients where owner_id=$1", [u.id])).rowCount).toBe(0);
  });
});
describe("request checks", () => {
  it("rejects cross-site writes and cookie writes without an origin", async () => {
    const u = await newUser();
    expect((await call(start, { body: { n: 1 }, origin: "https://evil.example" })).error?.code).toBe("BAD_ORIGIN");
    expect((await call(start, { body: { n: 1 }, origin: null, cookie: u.cookie })).error?.code).toBe("BAD_ORIGIN");
  });
  it("reports field errors without echoing input, and rejects unknown fields", async () => {
    const r = await call(start, { body: { n: "secret-value", extra: 1 } });
    expect(r.status).toBe(400); expect(r.error?.fieldErrors).toHaveProperty("n");
    expect(JSON.stringify(r.error)).not.toContain("secret-value");
  });
  it("needs an idempotency key and rejects oversized bodies", async () => {
    expect((await call(start, { body: { n: 1 }, key: "abc" })).status).toBe(400);
    expect((await call(start, { body: { n: 1, pad: "x".repeat(300_000) } })).status).toBe(413);
  });
});
describe("jobs", () => {
  it("creates one job per key, charges quota once and rejects a changed payload", async () => {
    const key = randomUUID();
    const [a, b] = await Promise.all([call<Started>(start, { body: { n: 1 }, key }), call<Started>(start, { body: { n: 1 }, key })]);
    expect(a.status).toBe(202); expect(b.data).toEqual(a.data);
    expect((await call(start, { body: { n: 2 }, key })).error?.code).toBe("IDEMPOTENCY_MISMATCH");
    expect((await call(start, { body: { n: 3 } })).status).toBe(202);
    expect((await call(start, { body: { n: 4 } })).status).toBe(429);
  });
  it("shows a job only to its owner or token holder", async () => {
    const anon = (await call<Started>(start, { body: { n: 1 } })).data, u = await newUser(), other = await newUser();
    const mine = (await call<Started>(start, { body: { n: 1 }, cookie: u.cookie })).data;
    const get = (id: string, o: object) => call(getJob, { params: { id }, ...o }).then((r) => r.status);
    expect(await get(anon.jobId, { token: anon.accessToken })).toBe(200);
    expect(await get(anon.jobId, {})).toBe(404);
    expect(await get(anon.jobId, { token: "A".repeat(43) })).toBe(404);
    expect(await get(mine.jobId, { cookie: u.cookie })).toBe(200);
    expect(await get(mine.jobId, { cookie: other.cookie })).toBe(404);
    expect(await get("not-a-uuid", { cookie: u.cookie })).toBe(404);
    expect((await call(cancel, { params: { id: mine.jobId }, cookie: other.cookie, body: {} })).status).toBe(404);
  });
  it("delivers through outbox and transport exactly once in effect", async () => {
    const { jobId } = (await call<Started>(start, { body: { n: 1 } })).data;
    const t = postgresTransport(20); let runs = 0;
    t.consume("scan", (id) => { runs++; return runJob(id, ok); }, 2);
    expect(await dispatch(t)).toBe(1); expect(await dispatch(t)).toBe(0);
    await expect.poll(async () => (await state(jobId)).status).toBe("succeeded");
    await t.close(); expect(runs).toBe(1);
  });
  it("prints a PDF while every scan slot is busy", async () => {
    const scan = (await call<Started>(start, { body: { n: 1 } })).data, u = await newUser();
    const print = (await admin.query("insert into jobs (owner_id, kind, input_json, idempotency_scope, idempotency_key, payload_hash) values ($1,'report_pdf','{}','t',$2,'h') returning id", [u.id, randomUUID()])).rows[0].id as string;
    await admin.query("insert into job_outbox (job_id) values ($1)", [print]);
    let release = () => {}; const busy = new Promise<void>((r) => { release = r; }), t = postgresTransport(20), done: string[] = [];
    t.consume("scan", () => busy, 1); t.consume("print", async (id) => { done.push(id); await claim(id); }, 1); await dispatch(t);
    await expect.poll(() => done).toEqual([print]); expect((await state(scan.jobId)).status).toBe("queued"); release(); await t.close();
  });
  it("lets only one worker claim, and discards a late result from a lost one", async () => {
    const { jobId } = (await call<Started>(start, { body: { n: 1 } })).data;
    const claims = (await Promise.all([claim(jobId), claim(jobId), claim(jobId)])).filter(Boolean);
    expect(claims).toHaveLength(1);
    await admin.query("update jobs set heartbeat_at = now() - interval '5 minutes' where id=$1", [jobId]);
    expect(await reconcile()).toMatchObject({ requeued: 1 });
    const second = await claim(jobId); expect(second?.attempts).toBe(2);
    let saved = false;
    expect(await finish(claims[0]!, "succeeded", null, async () => { saved = true; })).toBe(false);
    expect(saved).toBe(false); expect((await state(jobId)).status).toBe("running");
  });
  it("retries transient failures twice, then fails", async () => {
    const { jobId } = (await call<Started>(start, { body: { n: 1 } })).data;
    for (let i = 1; i <= 3; i++) { await runJob(jobId, failing(() => new TransientError("UPSTREAM"))); expect((await state(jobId)).status).toBe(i < 3 ? "queued" : "failed"); }
    expect(await state(jobId)).toMatchObject({ attempts: 3, error_code: "UPSTREAM" });
  });
  it("does not retry permanent failures and hides internal errors", async () => {
    const a = (await call<Started>(start, { body: { n: 1 } })).data, b = (await call<Started>(start, { body: { n: 2 } })).data;
    await runJob(a.jobId, failing(() => new JobError("HOST_NOT_FOUND"))); expect(await state(a.jobId)).toMatchObject({ status: "failed", error_code: "HOST_NOT_FOUND", attempts: 1 });
    await runJob(b.jobId, failing(() => new Error("password=1"))); expect(await state(b.jobId)).toMatchObject({ status: "failed", error_code: "INTERNAL" });
  });
  it("ends a hanging job at its deadline", async () => {
    const { jobId } = (await call<Started>(start, { body: { n: 1 } })).data;
    await runJob(jobId, hang(100)); expect(await state(jobId)).toMatchObject({ status: "failed", error_code: "TIMEOUT" });
  });
  it("cancels a queued job and a running job", async () => {
    const q = (await call<Started>(start, { body: { n: 1 } })).data, r = (await call<Started>(start, { body: { n: 2 } })).data;
    const stop = (s: Started) => call<{ status: string }>(cancel, { params: { id: s.jobId }, token: s.accessToken, body: {} });
    expect((await stop(q)).data.status).toBe("canceled"); expect(await claim(q.jobId)).toBeNull();
    const running = runJob(r.jobId, hang(20_000), 50);
    await expect.poll(async () => (await state(r.jobId)).status).toBe("running");
    await stop(r); await running;
    expect((await state(r.jobId)).status).toBe("canceled");
  });
});
