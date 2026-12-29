import pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { QUESTION_IDS } from "@contracts";
import { POST as assess } from "@/app/api/v1/business-assessments/route";
import { POST } from "@/app/api/v1/estimates/route";
import { GET as pricing } from "@/app/api/v1/pricing/route";
import { GET as getReport } from "@/app/api/v1/reports/[id]/route";
import { DEFAULT_RATE_CARD, RATE_CARD_VERSION } from "@/features/cost-calculator/default-rates";
import { closePool } from "@/lib/db";
import { seedDev } from "../../scripts/seed-dev";
import { call } from "./helpers";

const admin = new pg.Client({ connectionString: process.env.ADMIN_DATABASE_URL });
const body = { projectType: "website", features: ["cms"], platforms: ["web"], integrations: 0, extraLanguages: 1, design: "custom", complexity: "standard", maintenance: "basic", currency: "BDT", locale: "en" };
type Made = { id: string; accessToken: string };
type Report = { result: { total: { low: number; high: number }; rateCard: { version: string; ownerApproved: boolean }; fx: { rate: string; effectiveAt: string } | null; recommendations: { estimate: { currency: string } | null }[] } };
const read = async (m: Made) => (await call<Report>(getReport, { params: { id: m.id }, token: m.accessToken })).data.result;
beforeAll(() => admin.connect().then(() => undefined)); afterAll(async () => { await closePool(); await admin.end(); });

it("gives no estimate and no pricing without a published rate card or a rate for the currency (C05)", async () => {
  expect((await call(POST, { body })).error?.code).toBe("RATES_UNAVAILABLE"); expect((await call(pricing)).error?.code).toBe("RATES_UNAVAILABLE");
  await seedDev(process.env.ADMIN_DATABASE_URL!); await admin.query("delete from fx_rates where quote='IQD'");
  expect((await call(POST, { body: { ...body, currency: "IQD" } })).error?.code).toBe("FX_UNAVAILABLE"); expect((await call<{ currencies: string[] }>(pricing)).data.currencies).toEqual(["USD", "BDT"]);
  expect((await admin.query("select 1 from reports")).rowCount).toBe(0);
});
it("rejects incompatible features with a field error", async () => { const r = await call(POST, { body: { ...body, features: ["pos"] } }); expect(r.status).toBe(400); expect(r.error?.fieldErrors?.features).toContain("pos"); });
it("keeps an old estimate unchanged after prices and exchange rates change (C04)", async () => {
  const first = (await call<Made>(POST, { body })).data, before = await read(first); expect(before.rateCard).toMatchObject({ version: RATE_CARD_VERSION, ownerApproved: false }); expect(before.fx).toMatchObject({ rate: "125.34" });
  await admin.query("update rate_cards set status='archived' where status='published'");
  await admin.query("insert into rate_cards (version, base_currency, config_json, status, published_at) values ('v2','USD',$1,'published',now())", [JSON.stringify({ ...DEFAULT_RATE_CARD, hourlyRateMinor: { low: 2000, high: 16000 } })]);
  await admin.query("insert into fx_rates (base, quote, decimal_rate, effective_at, source_label) values ('USD','BDT',250.68,now(),'t'),('USD','BDT',999,now() + interval '1 day','future')");
  const second = await read((await call<Made>(POST, { body })).data); expect(second.fx?.rate).toBe("250.68"); expect(second.total.low / before.total.low).toBeCloseTo(4, 3); expect(await read(first)).toEqual(before);
});
it("prices business suggestions in the region's currency", async () => {
  const r = await read((await call<Made>(assess, { body: { industry: "retail", region: "bangladesh", locale: "en", answers: Object.fromEntries(QUESTION_IDS.map((q) => [q, 0])) } })).data); expect(r.recommendations.length).toBeGreaterThan(3); for (const x of r.recommendations) expect(x.estimate?.currency).toBe("BDT");
});
