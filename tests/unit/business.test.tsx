import { type Answer, type Answers, BusinessRequest, BusinessRules, DOMAINS, LOCALES, QUESTION_IDS } from "@contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_BUSINESS_RULES as R } from "@/features/business-audit/default-rules";
import { assess, recommend, tally } from "@/features/business-audit/score";
import { buildDoc } from "@/features/docs";
import { messagesFor } from "@/i18n/messages";
import { makeKit } from "@/lib/report/kit";
import { ReportView } from "@/lib/report/view";

const all = (v: Answer, n = 24): Answers => Object.fromEntries(QUESTION_IDS.slice(0, n).map((q) => [q, v]));
const score = (a: Answers) => { const x = assess(R, { industry: "retail", answers: a }); return [x.score, x.coveragePercent, x.scoreUnavailableReason]; };
describe("score and coverage (B02, B03)", () => {
  it("handles all-zero, all-max and mixed answers", () => {
    expect(score(all(0))).toEqual([0, 100, null]); expect(score(all(4))).toEqual([100, 100, null]); expect(score(all(2))).toEqual([50, 100, null]);
    expect(score({ ...all(4), ...all(0, 12) })).toEqual([50, 100, null]); expect(score({ ...all(0), website_1: 1 })).toEqual([1, 100, null]);
  });
  it("keeps unknown out of the score but in the coverage denominator", () => {
    expect(score({ ...all(4), ...all("unknown", 6) })).toEqual([100, 75, null]); expect(score(all("unknown"))).toEqual([null, 0, "low_coverage"]); expect(score({})).toEqual([null, 0, "low_coverage"]);
  });
  it("removes N/A from both, and reports a zero denominator as unavailable", () => {
    expect(score({ ...all(4), ...all("na", 12) })).toEqual([100, 100, null]); expect(score(all("na"))).toEqual([null, null, "nothing_applicable"]);
    expect(score({ ...all("na"), website_1: 3 })).toEqual([75, 100, null]); expect(score({ ...all("na"), website_1: "unknown" })).toEqual([null, 0, "low_coverage"]);
  });
  it("suppresses below 60% and shows at exactly 60%", () => {
    const five = R.questions.slice(0, 5), some = (n: number): Answers => all(4, n);
    expect(tally(five, some(3))).toEqual({ score: 100, reason: null, coverage: 60 }); expect(tally(five, some(2))).toEqual({ score: null, reason: "low_coverage", coverage: 40 });
    expect(score(all(4, 14))).toEqual([null, 58, "low_coverage"]); expect(score(all(4, 15))).toEqual([100, 62, null]);
  });
  it("respects weights and gives every area the same total weight", () => {
    const q = [{ ...R.questions[0]!, weight: 3 }, { ...R.questions[1]!, weight: 1 }]; expect(tally(q, { website_1: 4, website_2: 0 }).score).toBe(75);
    const w = DOMAINS.map((d) => R.questions.filter((x) => x.domain === d).reduce((s, x) => s + x.weight, 0)); expect(new Set(w).size).toBe(1);
  });
});
describe("recommendations (B04)", () => {
  it("follow only from numeric answers and list them", () => {
    expect(recommend(R, { industry: "retail", answers: all("unknown") })).toEqual([]); expect(recommend(R, { industry: "retail", answers: all("na") })).toEqual([]); expect(recommend(R, { industry: "retail", answers: all(4) })).toEqual([]);
    const crm = recommend(R, { industry: "other", answers: { ...all(4), sales_1: 2, sales_2: 0 } }); expect(crm).toEqual([{ solution: "crm", priority: "high", because: [{ question: "sales_1", answer: 2 }, { question: "sales_2", answer: 0 }] }]);
    expect(recommend(R, { industry: "other", answers: { ...all(4), sales_1: 2, sales_2: 3 } })).toEqual([]);
  });
  it("respect industry limits and priority order", () => {
    const at = (industry: "retail" | "services") => recommend(R, { industry, answers: all(0) }).map((r) => r.solution);
    expect(at("retail")).toEqual(["security", "website", "crm", "pos", "inventory", "automation"]); expect(at("services")).toEqual(["security", "website", "crm", "inventory", "booking", "automation"]);
  });
});
it("validates input and the rule set itself (B01)", () => {
  const base = { industry: "retail", region: "iraq", answers: {}, locale: "en" }, ok = (x: object) => BusinessRequest.safeParse({ ...base, ...x }).success;
  expect(ok({})).toBe(true); expect(ok({ size: "solo" })).toBe(true);
  for (const bad of [{ industry: undefined }, { region: undefined }, { region: "mars" }, { answers: { website_1: 5 } }, { answers: { website_1: 1.5 } }, { answers: { website_1: "yes" } }, { answers: { nope_1: 1 } }, { score: 100 }]) expect(ok(bad), JSON.stringify(bad)).toBe(false);
  expect(BusinessRules.safeParse(R).success).toBe(true);
});
it.each(LOCALES)("report renders completely in %s", (l) => {
  for (const answers of [all(0), all("na"), {}]) {
    const a = assess(R, { industry: "food", answers });
    const doc = buildDoc(makeKit(l, messagesFor(l)), { id: "x", kind: "business", title: "t", status: "succeeded", sourceType: "self_reported", schemaVersion: 1, engineVersion: "e", createdAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-01-02T00:00:00.000Z", previousReportId: null, input: { industry: "food", region: "iraq", size: "2-10" }, result: { ...a, recommendations: a.recommendations.map((r, i) => ({ ...r, estimate: i ? null : { lowMinor: 100000, highMinor: 250050, currency: "USD", rateCardVersion: "v" } })), answers, limitations: ["self_reported", "equal_weights"], rulesVersion: "r" } });
    expect(renderToStaticMarkup(<ReportView doc={doc} />)).toContain("rd-stat");
  }
});
