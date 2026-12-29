// Three operational checks on a fresh local stack: API latency, recovery of a killed worker, and backup with restore.
//   npx tsx scripts/ops-drill.ts        (needs `npm run build` first; takes about a minute)
import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import pg from "pg";
import { startFixtures } from "../tests/fixtures/sites";
import { freePort, startPg } from "./local-pg";
import { seedDev } from "./seed-dev";

const dir = `.local/drill-${process.pid}`, db = await startPg(dir, { persistent: false }), fx = await startFixtures(), port = await freePort(), url = `http://localhost:${port}`; await seedDev(db.admin);
const env: NodeJS.ProcessEnv = { ...process.env, APP_ENV: "local", APP_URL: url, TOKEN_HASH_SECRET: "drill-only-secret-drill-only-secret-00", DATABASE_URL: db.web, WORKER_DATABASE_URL: db.worker, LOCAL_STORAGE_DIR: `${dir}-files`, SCAN_FIXTURE_MAP: fx.map, SCANS_PER_HOUR_ANONYMOUS: "1000" };
const admin = new pg.Client({ connectionString: db.admin }); await admin.connect();
const run = (args: string[]): ChildProcess => spawn(process.execPath, args, { env, stdio: ["ignore", "ignore", "inherit", "ipc"] }), kids: ChildProcess[] = [], worker = () => { const w = run(["--import", "tsx", "worker/main.ts"]); kids.push(w); return w; };
const wait = async (what: string, ms: number, ok: () => Promise<boolean>) => { const end = Date.now() + ms; while (!(await ok())) { if (Date.now() > end) throw new Error(`timed out: ${what}`); await new Promise((r) => setTimeout(r, 200)); } };
let failed = false; const report = (name: string, ok: boolean, detail: string) => { if (!ok) failed = true; console.log(`${ok ? "PASS" : "FAIL"} ${name}: ${detail}`); };
const post = (path: string, body: unknown, cookie = "") => fetch(`${url}/api/v1${path}`, { method: "POST", headers: { "content-type": "application/json", origin: url, "idempotency-key": randomUUID(), cookie }, body: JSON.stringify(body) });
try {
  kids.push(run(["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "localhost"])); await wait("web", 30_000, () => fetch(`${url}/api/health`).then((r) => r.ok, () => false));
  // 1. Latency of ordinary endpoints, 20 callers at once.
  const signUp = await post("/auth/sign-up", { email: "drill@example.test", password: "drill password" }), cookie = signUp.headers.get("set-cookie")!.split(";")[0]!, est = { projectType: "website", features: ["cms"], platforms: ["web"], integrations: 1, extraLanguages: 1, design: "custom", complexity: "standard", maintenance: "basic", currency: "BDT", locale: "en" };
  const made = (await (await post("/estimates", est, cookie)).json()).data.id as string, get = (p: string) => () => fetch(`${url}/api/v1${p}`, { headers: { cookie } });
  const calls: [string, () => Promise<Response>][] = [["GET /pricing", get("/pricing")], ["GET /reports", get("/reports")], ["GET /reports/:id", get(`/reports/${made}`)], ["GET /proposals", get("/proposals")], ["POST /estimates", () => post("/estimates", est, cookie)]];
  for (const [, f] of calls) await f(); // warm up once, as a running server would be
  for (const [name, f] of calls) {
    await admin.query("delete from rate_limits"); const total = name.startsWith("POST") ? 60 : 400, ms: number[] = []; let left = total, bad = 0;
    await Promise.all(Array.from({ length: 20 }, async () => { while (left-- > 0) { const t = performance.now(), r = await f(); await r.arrayBuffer(); ms.push(performance.now() - t); if (!r.ok) bad++; } })); ms.sort((a, b) => a - b);
    const p95 = ms[Math.floor(ms.length * 0.95)]!; report(`N03 ${name}`, p95 < 500 && !bad, `p50 ${ms[ms.length >> 1]!.toFixed(0)} ms, p95 ${p95.toFixed(0)} ms, ${total} requests, ${bad} errors`);
  }
  // 2. Kill a worker in the middle of a scan; another one must finish the job exactly once.
  const first = worker(), job = (await (await post("/audits", { url: "http://poor.fixture.test", locale: "en" })).json()).data.jobId as string, state = async () => (await admin.query("select status, attempts from jobs where id=$1", [job])).rows[0] as { status: string; attempts: number };
  await wait("job running", 30_000, async () => (await state()).status === "running"); await new Promise((r) => setTimeout(r, 1500)); first.kill("SIGKILL"); const at = Date.now(); worker();
  await wait("recovery", 110_000, async () => !["queued", "running"].includes((await state()).status)); const s = await state(), reports = (await admin.query("select 1 from reports where job_id=$1", [job])).rowCount;
  report("N07 queue recovery", s.status === "succeeded" && s.attempts === 2 && reports === 1, `status ${s.status} on attempt ${s.attempts}, ${reports} report, ${Math.round((Date.now() - at) / 1000)} s after the kill`);
  // 3. Logical backup of every table, restored into an empty, freshly migrated database.
  const t0 = Date.now(), tables = (await admin.query("select schemaname as s, tablename as t from pg_tables where schemaname in ('public','auth') order by 1,2")).rows as { s: string; t: string }[], dump = new Map<string, unknown[]>();
  await admin.query("begin isolation level repeatable read read only"); for (const x of tables) dump.set(`${x.s}.${x.t}`, (await admin.query(`select to_jsonb(x) as r from ${x.s}.${x.t} x`)).rows.map((r) => r.r)); await admin.query("commit");
  const second = await startPg(`${dir}-restore`, { persistent: false }), to = new pg.Client({ connectionString: second.admin }); await to.connect(); let rows = 0; const differ: string[] = [];
  try {
    await to.query("begin"); await to.query("set local session_replication_role = replica"); // restores rows as they were, without firing triggers
    for (const x of tables) { const name = `${x.s}.${x.t}`, data = dump.get(name)!; rows += data.length; await to.query(`insert into ${name} overriding system value select * from jsonb_populate_recordset(null::${name}, $1::jsonb)`, [JSON.stringify(data)]); }
    await to.query("commit"); const sum = (c: pg.Client, n: string) => c.query(`select count(*)::int as n, md5(coalesce(string_agg(to_jsonb(x)::text, '|' order by to_jsonb(x)::text),'')) as h from ${n} x`).then((r) => JSON.stringify(r.rows[0]));
    kids.forEach((k) => k.kill()); await new Promise((r) => setTimeout(r, 500));
    for (const x of tables) { const n = `${x.s}.${x.t}`; if (["public.rate_limits", "public.jobs"].includes(n)) continue; if ((await sum(admin, n)) !== (await sum(to, n))) differ.push(n); }
    const immutable = await to.query("update reports set result_json='{}'").then(() => false, () => true); report("N07 backup and restore", !differ.length && rows > 0 && immutable, `${tables.length} tables, ${rows} rows, checksums ${differ.length ? `differ in ${differ}` : "match"}, triggers active after restore, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } finally { await to.end(); await second.stop(); }
} catch (e) { failed = true; console.error(e); } finally {
  kids.forEach((k) => k.kill()); await admin.end(); await fx.stop(); await db.stop(); for (const d of [dir, `${dir}-files`, `${dir}-restore`]) rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
process.exit(failed ? 1 : 0);
