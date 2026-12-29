import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as postAudit } from "@/app/api/v1/audits/route";
import { GET as getFile } from "@/app/api/v1/files/[id]/route";
import { GET as getJob } from "@/app/api/v1/jobs/[id]/route";
import { GET as list } from "@/app/api/v1/reports/route";
import { DELETE as del, GET as getReport } from "@/app/api/v1/reports/[id]/route";
import { POST as claimIt } from "@/app/api/v1/reports/[id]/claim/route";
import { POST as pdf } from "@/app/api/v1/reports/[id]/pdf/route";
import { closePool } from "@/lib/db";
import { storage } from "@/lib/storage";
import { closeWorkerPool } from "@worker/db";
import { handlers, shutdownHandlers } from "@worker/handlers";
import { runJob } from "@worker/queue/runner";
import { startFixtures } from "../fixtures/sites";
import { call, newUser } from "./helpers";

const admin = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL });
let fx: Awaited<ReturnType<typeof startFixtures>>;
beforeAll(async () => { await admin.connect(); fx = await startFixtures(); process.env.SCAN_FIXTURE_MAP = fx.map; });
afterAll(async () => { await shutdownHandlers(); await fx.stop(); await closePool(); await closeWorkerPool(); await admin.end(); });
type Started = { jobId: string; accessToken: string };
type Job = { status: string; reportId: string; errorCode: string | null; fileUrl: string | null };
const url = (site: string) => `http://${site}.fixture.test/`;

describe("website audits end to end (W01, W05, S03, S04, S06)", () => {
  it("rejects unsafe addresses before any job or quota exists", async () => {
    for (const u of ["ftp://a.com", "http://user:p@a.com", "http://10.0.0.1", "http://localhost", "nonsense", "http://a.com:81"]) { const r = await call(postAudit, { body: { url: u, locale: "en" } }); expect([r.status, r.error?.code]).toEqual([400, "UNSAFE_URL"]); }
    expect((await admin.query("select 1 from jobs")).rowCount).toBe(0); expect((await admin.query("select 1 from rate_limits")).rowCount).toBe(0);
  });
  it("runs a real scan with Lighthouse, stores metrics, prints a PDF, then claims and deletes the report", { timeout: 90_000 }, async () => {
    const { jobId, accessToken: token } = (await call<Started>(postAudit, { body: { url: url("poor"), locale: "en" } })).data;
    await runJob(jobId, handlers);
    const job = (await call<Job>(getJob, { params: { id: jobId }, token })).data;
    expect(job.errorCode).toBeNull(); expect(job.status).toBe("succeeded");
    const at = { params: { id: job.reportId } }, report = await call<{ sourceType: string; result: { metrics: { key: string; value: unknown }[]; findings: unknown[] } }>(getReport, { ...at, token });
    expect(report.data.sourceType).toBe("demo"); expect(report.data.result.findings.length).toBeGreaterThan(8);
    expect(report.data.result.metrics.find((m) => m.key === "lab.performance")?.value).toEqual(expect.any(Number));
    expect(Number((await admin.query("select count(*) from audit_metrics where report_id=$1", [job.reportId])).rows[0].count)).toBe(report.data.result.metrics.length);
    expect((await call(getReport, at)).status).toBe(404); expect((await call(getReport, { ...at, token: "B".repeat(43) })).status).toBe(404);
    // PDF
    for (const locale of ["en", "bn", "ar"]) {
      const started = (await call<{ jobId: string }>(pdf, { ...at, token, body: { locale } })).data; await runJob(started.jobId, handlers);
      const done = (await call<Job>(getJob, { params: { id: started.jobId }, token })).data; expect(done.status).toBe("succeeded");
      const link = new URL(done.fileUrl!, "http://x"), id = link.pathname.split("/").at(-1)!;
      const file = await call(getFile, { params: { id }, path: done.fileUrl! }); expect(file.status).toBe(200); const bytes = Buffer.from(await file.res.arrayBuffer());
      expect(bytes.subarray(0, 5).toString()).toBe("%PDF-"); expect(bytes.includes("/StructTreeRoot")).toBe(true); expect(bytes.includes("/Lang")).toBe(true);
      expect((await call(getFile, { params: { id }, path: `/api/v1/files/${id}?exp=9999999999&sig=x` })).status).toBe(404);
    }
    expect((await call<{ fileUrl: string }>(pdf, { ...at, token, body: { locale: "en" } })).data.fileUrl).toContain("sig="); // reused, no new job
    expect((await call(pdf, { ...at, body: { locale: "en" } })).status).toBe(404);
    // claim
    const u = await newUser(), other = await newUser();
    expect((await call(claimIt, { ...at, cookie: u.cookie, token: "C".repeat(43), body: {} })).status).toBe(404); expect((await call(claimIt, { ...at, token, body: {} })).status).toBe(401);
    expect((await call(claimIt, { ...at, cookie: u.cookie, token, body: {} })).status).toBe(200);
    expect((await call(getReport, { ...at, token })).status).toBe(404); expect((await call(getReport, { ...at, cookie: u.cookie })).status).toBe(200); expect((await call(getReport, { ...at, cookie: other.cookie })).status).toBe(404);
    expect((await call<{ items: unknown[] }>(list, { cookie: u.cookie })).data.items).toHaveLength(1); expect((await call<{ items: unknown[] }>(list, { cookie: other.cookie })).data.items).toHaveLength(0);
    // delete
    expect((await storage().list()).length).toBe(3); expect((await call(del, { ...at, cookie: other.cookie, method: "DELETE", body: {} })).status).toBe(404);
    expect((await call(del, { ...at, cookie: u.cookie, method: "DELETE", body: {} })).status).toBe(200); expect((await call(getReport, { ...at, cookie: u.cookie })).status).toBe(404); expect(await storage().list()).toEqual([]);
  });
  it("records a clear reason when the site cannot be opened, and creates no report", async () => {
    const { jobId, accessToken: token } = (await call<Started>(postAudit, { body: { url: url("metadata"), locale: "en" } })).data; await runJob(jobId, handlers);
    expect((await call<Job>(getJob, { params: { id: jobId }, token })).data).toMatchObject({ status: "failed", errorCode: "UNSAFE_REDIRECT", reportId: null });
  });
  it("hides an expired report and pages through history without gaps", async () => {
    const u = await newUser();
    for (let i = 0; i < 5; i++) await admin.query("insert into reports (id, owner_id, kind, schema_version, engine_version, source_type, status, title, input_json, result_json, expires_at, created_at) values ($1,$2,'website',1,'e','measured','succeeded',$3,'{}','{}', now() + ($4 || ' days')::interval, now() + ($5 || ' ms')::interval)", [randomUUID(), u.id, `r${i}`, i === 0 ? -1 : 1, i]);
    const a = (await call<{ items: { title: string }[]; nextCursor: string }>(list, { cookie: u.cookie, path: "/api/v1/reports?limit=3" })).data, b = (await call<{ items: { title: string }[]; nextCursor: null }>(list, { cookie: u.cookie, path: `/api/v1/reports?limit=3&cursor=${encodeURIComponent(a.nextCursor)}` })).data;
    expect([...a.items, ...b.items].map((r) => r.title)).toEqual(["r4", "r3", "r2", "r1"]); expect(b.nextCursor).toBeNull();
  });
});
