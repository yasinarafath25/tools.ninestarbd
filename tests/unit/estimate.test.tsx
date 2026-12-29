import { type EstimateInput, EstimateRequest, EstimateResult, type FxSnapshot, LOCALES, RateCardConfig } from "@contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_BUSINESS_RULES } from "@/features/business-audit/default-rules";
import { priceSolutions } from "@/features/business-audit/pricing";
import { DEFAULT_RATE_CARD } from "@/features/cost-calculator/default-rates";
import { convert, divRound, estimate, parseRate } from "@/features/cost-calculator/engine";
import { buildDoc } from "@/features/docs";
import { messagesFor } from "@/i18n/messages";
import { formatMoney } from "@/lib/money/format";
import { makeKit } from "@/lib/report/kit";
import { ReportView } from "@/lib/report/view";

const h = (low: number, high: number) => ({ low, high });
const config: RateCardConfig = { ...structuredClone(DEFAULT_RATE_CARD), hourlyRateMinor: h(1000, 2000), contingencyBps: h(1000, 2000), weeklyCapacityHours: 40, base: { website: h(10, 20), ecommerce: h(0, 0), mobile: h(30, 40), custom: h(40, 41) }, design: { template: h(0, 0), custom: h(5, 10), premium: h(9, 9) }, platform: h(10, 10), integration: h(2, 4), language: h(1, 3) };
const card = { version: "v1", baseCurrency: "USD" as const, ownerApproved: true, config };
const input = (o: Partial<EstimateInput> = {}): EstimateInput => ({ projectType: "website", features: [], platforms: ["web"], integrations: 0, extraLanguages: 0, design: "template", complexity: "standard", maintenance: "none", currency: "USD", ...o });
const fx = (quote: "BDT" | "IQD", rate: string): FxSnapshot => ({ base: "USD", quote, rate, effectiveAt: "2026-12-01T00:00:00.000Z", sourceLabel: "test" });
const kind = (f: () => unknown) => { try { f(); return "ok"; } catch (e) { return (e as { kind: string }).kind; } };

describe("cost (C02)", () => {
  it("matches a hand calculation", () => {
    // Low: (10+5) + 2*2 + 1*1 = 20 h x $10 = $200, +10% = $220. High: (20+10) + 2*4 + 1*3 = 41 h x $20 = $820, +20% = $984.
    const r = estimate(input({ design: "custom", integrations: 2, extraLanguages: 1 }), card, null);
    expect(r.subtotal).toEqual(h(20000, 82000)); expect(r.contingency).toEqual(h(2000, 16400)); expect(r.total).toEqual(h(22000, 98400)); expect(r.hours).toEqual(h(20, 41)); expect(r.recurringMonthly).toBeNull();
  });
  it("applies complexity to hours, and keeps maintenance out of the total", () => {
    const a = estimate(input({ complexity: "complex", maintenance: "basic" }), card, null); expect(a.subtotal).toEqual(h(14000, 56000)); expect(a.recurringMonthly).toEqual(h(3000, 12000)); expect(a.total).toEqual(h(15400, 67200));
  });
  it("adds up exactly and keeps low <= high for every option in every currency", () => {
    const real = { ...card, config: DEFAULT_RATE_CARD };
    for (const projectType of ["website", "ecommerce", "mobile", "custom"] as const) for (const complexity of ["simple", "standard", "complex"] as const) for (const [currency, f] of [["USD", null], ["BDT", fx("BDT", "121.87654321")], ["IQD", fx("IQD", "1310.5")]] as const) {
      const features = (Object.keys(DEFAULT_RATE_CARD.features) as EstimateInput["features"]).filter((x) => DEFAULT_RATE_CARD.features[x]!.projectTypes.includes(projectType));
      const r = estimate(input({ projectType, platforms: projectType === "mobile" ? ["android", "ios"] : ["web"], features: features.filter((x) => (DEFAULT_RATE_CARD.features[x]!.requires ?? []).every((q) => features.includes(q))), complexity, currency, integrations: 10, extraLanguages: 5, maintenance: "active" }), real, f);
      expect(EstimateResult.safeParse(r).success).toBe(true);
      for (const s of ["low", "high"] as const) { expect(r.lines.reduce((n, l) => n + l.amount[s], 0)).toBe(r.subtotal[s]); expect(r.subtotal[s] + r.contingency[s]).toBe(r.total[s]); }
      for (const x of [...r.lines.map((l) => l.amount), r.total, r.weeks, r.recurringMonthly!]) expect(x.low).toBeLessThanOrEqual(x.high);
    }
  });
  it("handles a zero-hour project", () => { const r = estimate(input({ projectType: "ecommerce" }), card, null); expect(r.total).toEqual(h(0, 0)); expect(r.weeks).toEqual(h(0, 0)); });
});
it("rounds the timeline up at the week boundary (C03)", () => { expect(estimate(input({ projectType: "custom" }), card, null).weeks).toEqual(h(1, 2)); });
describe("money and FX (C04, C05)", () => {
  it("rounds halves up, once", () => { expect([divRound(5n, 2n), divRound(4n, 3n), divRound(5n, 3n), divRound(0n, 7n)]).toEqual([3n, 1n, 2n, 0n]); });
  it("respects currency exponents without floating point", () => {
    expect(convert(100, "USD", "BDT", "122")).toBe(12200); expect(convert(100, "USD", "IQD", "1310")).toBe(1_310_000); expect(convert(1, "USD", "BDT", "122.005")).toBe(122); expect(convert(100, "USD", "BDT", "122.005")).toBe(12201); expect(convert(1_310_000, "IQD", "USD", "0.00076336")).toBe(100);
    expect(formatMoney(12345, "USD", "en")).toMatch(/USD.123\.45/); expect(formatMoney(1_310_000, "IQD", "en")).toMatch(/IQD.1,310$/); expect(formatMoney(1500, "IQD", "en")).toMatch(/1\.500/);
  });
  it.each(["0", "", "-1", "1e3", "1,5", "NaN", "0.00000000", "1.123456789"])("refuses rate %j", (r) => expect(kind(() => parseRate(r))).toBe("FX_UNAVAILABLE"));
  it("gives no estimate when a rate is missing or for another pair", () => {
    expect(kind(() => estimate(input({ currency: "BDT" }), card, null))).toBe("FX_UNAVAILABLE"); expect(kind(() => estimate(input({ currency: "BDT" }), card, fx("IQD", "1310")))).toBe("FX_UNAVAILABLE");
    const { blog: _b, ...features } = config.features; expect(kind(() => estimate(input({ features: ["cms", "blog"] }), { ...card, config: { ...config, features } }, null))).toBe("RATES_UNAVAILABLE");
  });
});
it("rejects invalid and incompatible input (C01, C05)", () => {
  const bad = (o: object) => EstimateRequest.safeParse({ ...input(), locale: "en", ...o }).success;
  expect(bad({})).toBe(true); for (const o of [{ integrations: -1 }, { integrations: 11 }, { integrations: 1.5 }, { extraLanguages: -1 }, { platforms: [] }, { features: ["cms", "cms"] }, { features: ["teleport"] }, { projectType: "rocket" }, { currency: "EUR" }, { total: 1 }]) expect(bad(o), JSON.stringify(o)).toBe(false);
  for (const o of [{ features: ["pos"] }, { projectType: "custom", features: ["pos"] }, { features: ["blog"] }, { platforms: ["ios"] }, { projectType: "mobile", platforms: ["web"] }] as Partial<EstimateInput>[]) expect(kind(() => estimate(input(o), card, null)), JSON.stringify(o)).toBe("INCOMPATIBLE");
});
it("the provisional rate card is valid, inverted ranges are not, and every business preset can be priced", () => {
  expect(RateCardConfig.safeParse(DEFAULT_RATE_CARD).success).toBe(true); expect(RateCardConfig.safeParse({ ...DEFAULT_RATE_CARD, platform: h(5, 1) }).success).toBe(false);
  const recs = DEFAULT_BUSINESS_RULES.recommendations.map((r) => ({ solution: r.solution, priority: r.priority, because: [] }));
  for (const r of priceSolutions(recs, DEFAULT_BUSINESS_RULES, { ...card, config: DEFAULT_RATE_CARD }, fx("BDT", "122"), "BDT")) expect(r.estimate, r.solution).toMatchObject({ currency: "BDT" });
  expect(priceSolutions(recs, DEFAULT_BUSINESS_RULES, null, null, "BDT").every((r) => r.estimate === null)).toBe(true);
});
it.each(LOCALES)("report renders completely in %s", (l) => {
  const r = estimate(input({ projectType: "custom", features: ["accounts", "inventory", "pos"], platforms: ["web", "ios"], integrations: 1, extraLanguages: 2, maintenance: "active", currency: "IQD" }), { ...card, ownerApproved: false }, fx("IQD", "1310"));
  const doc = buildDoc(makeKit(l, messagesFor(l)), { id: "x", kind: "estimate", title: "custom", status: "succeeded", sourceType: "estimated", schemaVersion: 1, engineVersion: "e", createdAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-01-02T00:00:00.000Z", previousReportId: null, input: {}, result: r });
  expect(renderToStaticMarkup(<ReportView doc={doc} />)).toContain("IQD"); expect(doc.notices).toHaveLength(1);
});
