import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { QUESTION_IDS } from "@contracts";
import { POST } from "@/app/api/v1/business-assessments/route";
import { GET as getReport } from "@/app/api/v1/reports/[id]/route";
import { closePool } from "@/lib/db";
import { seedDev, seedDrafts } from "../../scripts/seed-dev";
import { call, newUser } from "./helpers";

const admin = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL });
const answers = Object.fromEntries(QUESTION_IDS.map((q) => [q, 0])), body = { industry: "retail", region: "bangladesh", answers, locale: "en" };
type Made = { id: string; accessToken: string | null };
beforeAll(() => admin.connect().then(() => undefined)); afterAll(async () => { await closePool(); await admin.end(); });

it("stays unavailable until rules are published; drafts are not enough", async () => {
  expect((await call(POST, { body })).error?.code).toBe("RULES_UNAVAILABLE"); await seedDrafts(admin); expect((await call(POST, { body })).status).toBe(503);
  await seedDev(process.env.ADMIN_DATABASE_URL!); expect((await call(POST, { body })).status).toBe(201);
});
it("creates one report per key and rejects bad answers without creating anything", async () => {
  const key = randomUUID(), a = await call<Made>(POST, { body, key }), b = await call<Made>(POST, { body, key }); expect(b.data).toEqual(a.data); expect(a.data.accessToken).toBeTruthy();
  const n = async () => (await admin.query("select 1 from reports")).rowCount, before = await n();
  expect((await call(POST, { body: { ...body, answers: { website_1: 9 } } })).status).toBe(400); expect(await n()).toBe(before);
});
it("creates a new version when answers are edited and leaves the first untouched (B05)", async () => {
  const u = await newUser(), other = await newUser(), first = (await call<Made>(POST, { body, cookie: u.cookie })).data;
  const edited = { ...body, answers: { ...answers, website_1: 4 }, previousReportId: first.id };
  expect((await call(POST, { body: edited, cookie: other.cookie })).status).toBe(404);
  const second = (await call<Made>(POST, { body: edited, cookie: u.cookie })).data, read = async (id: string) => (await call<{ previousReportId: string | null; sourceType: string; result: { score: number } }>(getReport, { params: { id }, cookie: u.cookie })).data;
  expect(await read(second.id)).toMatchObject({ previousReportId: first.id, sourceType: "self_reported", result: { score: 4 } }); expect(await read(first.id)).toMatchObject({ previousReportId: null, result: { score: 0 } });
});
