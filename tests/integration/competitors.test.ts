import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { POST } from "@/app/api/v1/competitors/route";
import { GET as getJob } from "@/app/api/v1/jobs/[id]/route";
import { GET as getReport } from "@/app/api/v1/reports/[id]/route";
import { closePool } from "@/lib/db";
import { closeWorkerPool } from "@worker/db";
import { handlers, shutdownHandlers } from "@worker/handlers";
import { runJob } from "@worker/queue/runner";
import { startFixtures } from "../fixtures/sites";
import { call, newUser } from "./helpers";

const admin = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL }); let fx: Awaited<ReturnType<typeof startFixtures>>;
beforeAll(async () => { await admin.connect(); fx = await startFixtures(); process.env.SCAN_FIXTURE_MAP = fx.map; }); beforeEach(() => admin.query("delete from rate_limits").then(() => undefined));
afterAll(async () => { await shutdownHandlers(); await fx.stop(); await closePool(); await closeWorkerPool(); await admin.end(); });
const u = (s: string) => `http://${s}.fixture.test/`;
type Started = { jobId: string; accessToken: string }; type Job = { status: string; reportId: string; errorCode: string | null };
type Report = { status: string; result: { sites: { url: string; status: string; errorCode: string | null; cached: boolean; scan: { measuredAt: string } | null }[]; comparison: { metricKey: string; values: unknown[]; best: number[] }[] } };
const body = (primary: string, ...c: string[]) => ({ primaryUrl: u(primary), competitorUrls: c.map(u), locale: "en" });
async function run(b: object, cookie?: string) { const s = (await call<Started>(POST, { body: b, cookie })).data; await runJob(s.jobId, handlers); return { ...s, job: (await call<Job>(getJob, { params: { id: s.jobId }, token: s.accessToken, cookie })).data }; }

it("validates every address and rejects duplicates in any spelling (A01)", async () => {
  expect((await call(POST, { body: { ...body("good"), competitorUrls: [] } })).status).toBe(400); expect((await call(POST, { body: body("good", "rival", "poor", "hop", "down") })).status).toBe(400);
  expect((await call(POST, { body: { ...body("good"), competitorUrls: ["http://10.0.0.1"] } })).error?.fieldErrors).toHaveProperty(["competitorUrls.0"]);
  expect((await call(POST, { body: { primaryUrl: "https://example.com", competitorUrls: ["http://www.example.com/#top"], locale: "en" } })).error?.fieldErrors).toEqual({ "competitorUrls.0": "duplicate" });
});
it("charges one unit per address, all or nothing (N04)", async () => {
  const go = async (cookie: string | undefined, ...sites: string[]) => (await call(POST, { body: body(...(sites as ["good"])), cookie })).status, four = ["good", "rival", "poor", "hop"];
  expect(await go(undefined, ...four)).toBe(202); expect(await go(undefined, ...four)).toBe(202); expect(await go(undefined, "good", "rival", "poor")).toBe(429);
  // A new space in the same browser does not bring new checks.
  const user = await newUser(); expect(await go(user.cookie, "good", "rival", "poor")).toBe(429); expect(await go(user.cookie, "good", "rival")).toBe(202); expect(await go(user.cookie, "good", "rival")).toBe(429);
});
it("keeps comparing when one site fails, stores provenance, reuses fresh results and rescans stale ones (A02, A04, A05)", { timeout: 120_000 }, async () => {
  const user = await newUser(), other = await newUser(), a = await run(body("poor", "norobots", "good"), user.cookie); expect(a.job.status).toBe("partial");
  const read = (id: string, cookie: string) => call<Report>(getReport, { params: { id }, cookie }); expect((await read(a.job.reportId, other.cookie)).status).toBe(404);
  const r = (await read(a.job.reportId, user.cookie)).data; expect(r.result.sites.map((s) => [s.status, s.errorCode, s.cached])).toEqual([["succeeded", null, false], ["failed", "ROBOTS_DISALLOWED", false], ["succeeded", null, false]]);
  expect(r.result.comparison.find((c) => c.metricKey === "links.broken")).toMatchObject({ values: [2, null, 0], best: [2] });
  expect((await admin.query("select distinct split_part(metric_key,':',1) as p from audit_metrics where report_id=$1 order by 1", [a.job.reportId])).rows.map((x) => x.p)).toEqual(["site0", "site2"]);
  await admin.query("update scan_cache set measured_at = now() - interval '25 hours' where result_json->>'url' like '%poor%'"); const before = fx.hits.length;
  const b = await run(body("poor", "good"), user.cookie), s = (await read(b.job.reportId, user.cookie)).data; expect(b.job.status).toBe("succeeded"); expect(s.result.sites.map((x) => x.cached)).toEqual([false, true]); expect(s.result.sites[1]!.scan!.measuredAt).toBe(r.result.sites[2]!.scan!.measuredAt);
  expect(fx.hits.slice(before).some((h) => h.includes("good.fixture"))).toBe(false);
});
it("fails without a report when no site can be checked", async () => { const x = await run(body("norobots", "metadata")); expect(x.job).toMatchObject({ status: "failed", errorCode: "ALL_FAILED", reportId: null }); });
