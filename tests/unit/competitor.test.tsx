import { type CompetitorSite, LOCALES, type Metric } from "@contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { COMPARED, compareSites, COMPETITOR_LIMITATIONS, gapsFor } from "@/features/competitor/compare";
import { buildDoc } from "@/features/docs";
import { messagesFor } from "@/i18n/messages";
import { makeKit } from "@/lib/report/kit";
import { ReportView } from "@/lib/report/view";

const at = "2026-01-01T00:00:00.000Z";
const metric = (key: string, value: number | boolean | null, unit: Metric["unit"] = "score"): Metric => ({ key, value, unit, sourceType: value === null ? "unavailable" : "measured", evidence: {}, measuredAt: at, unavailableReason: value === null ? "timeout" : null });
const site = (metrics: Metric[] | null, o: { engineVersion?: string; profile?: string } = {}, i = 0): CompetitorSite => ({ role: i ? "competitor" : "primary", url: `https://s${i}.com/`, status: metrics ? "succeeded" : "failed", errorCode: metrics ? null : "HOST_NOT_FOUND", cached: i === 1, scan: metrics && { url: `https://s${i}.com/`, finalUrl: null, engineVersion: "e1", profile: "p1", measuredAt: at, metrics, coverage: { measured: 1, total: 1 }, ...o } });
const row = (sites: CompetitorSite[], key: string) => compareSites(sites).find((r) => r.metricKey === key);
const perf = (...v: (number | null)[]) => row(v.map((x, i) => site([metric("lab.performance", x)], {}, i)), "lab.performance")!;
describe("comparison (A03, A04)", () => {
  it("marks the best in the right direction, including ties", () => {
    expect(perf(50, 90).best).toEqual([1]); expect(perf(90, 50, 90).best).toEqual([0, 2]); expect(row([site([metric("lab.lcp", 3000, "ms")]), site([metric("lab.lcp", 1000, "ms")], {}, 1)], "lab.lcp")!.best).toEqual([1]);
    expect(row([site([metric("sec.csp", false, "bool")]), site([metric("sec.csp", true, "bool")], {}, 1)], "sec.csp")!.best).toEqual([1]);
  });
  it("treats ordinary run-to-run variation as equal", () => { expect(perf(94, 99).best).toEqual([]); expect(perf(93, 99).best).toEqual([1]); expect(perf(95, 99, 60).best).toEqual([0, 1]); });
  it("ranks nothing when values are equal, missing or alone", () => { expect(perf(90, 90).best).toEqual([]); expect(perf(null, 90)).toMatchObject({ values: [null, 90], best: [] }); expect(perf(null, null).best).toEqual([]); expect(perf(null, 80, 90).best).toEqual([2]); expect(perf(0, null, 10).best).toEqual([2]); });
  it("ignores values from another engine, profile or unit", () => {
    expect(row([site([metric("lab.performance", 10)]), site([metric("lab.performance", 90)], { engineVersion: "e2" }, 1)], "lab.performance")).toMatchObject({ values: [10, null], best: [] });
    expect(row([site([metric("lab.performance", 10)]), site([metric("lab.performance", 90)], { profile: "desktop" }, 1)], "lab.performance")!.best).toEqual([]); expect(row([site([metric("lab.lcp", 10, "ms")]), site([metric("lab.lcp", 5, "count")], {}, 1)], "lab.lcp")!.values).toEqual([10, null]);
  });
  it("keeps the others when one site failed, and gives advice only where another site measured better", () => {
    const s = [site([metric("lab.performance", 40), metric("sec.csp", false, "bool")]), site(null, {}, 1), site([metric("lab.performance", 95), metric("sec.csp", false, "bool")], {}, 2)], rows = compareSites(s);
    expect(rows.find((r) => r.metricKey === "lab.performance")).toMatchObject({ values: [40, null, 95], best: [2] }); expect(gapsFor(s, rows).map((f) => f.key)).toEqual(["performance"]);
    expect(gapsFor([site(null), s[2]!], compareSites([site(null), s[2]!]))).toEqual([]);
  });
});
it.each(LOCALES)("report renders in %s with failed, stored and missing data", (l) => {
  const sites = [site([metric("lab.performance", 40), metric("lab.lcp", null, "ms")]), site([metric("lab.performance", 95), metric("lab.lcp", 900, "ms")], {}, 1), site(null, {}, 2)], comparison = compareSites(sites);
  const html = (s: CompetitorSite[]) => renderToStaticMarkup(<ReportView doc={buildDoc(makeKit(l, messagesFor(l)), { id: "x", kind: "competitor", title: "t", status: "partial", sourceType: "measured", schemaVersion: 1, engineVersion: "e", createdAt: at, expiresAt: at, previousReportId: null, input: {}, result: { rulesVersion: "r", sites: s, comparison: compareSites(s), findings: gapsFor(s, comparison), coverage: { measured: 2, total: 3 }, limitations: [...COMPETITOR_LIMITATIONS] } })} />);
  expect(html(sites)).toContain("is-best"); expect(html([site(null), sites[1]!])).not.toContain("is-best"); const k = makeKit(l, messagesFor(l)); for (const [m] of COMPARED) expect(k.t(`metrics.${m.replace(".", "_")}`)).toBeTruthy();
});
