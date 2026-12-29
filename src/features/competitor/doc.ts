import type { CompetitorResult } from "@contracts";
import type { Kit, Level, ReportDoc, ReportView } from "@/lib/report/types";
import { findingBlock, header, limitations, metricLabel, statusText, valueText } from "../website-audit/doc";

const short = (u: string) => { const x = new URL(u); return x.hostname + (x.pathname === "/" ? "" : x.pathname); };
export function competitorDoc(k: Kit, r: ReportView): ReportDoc {
  const x = r.result as CompetitorResult, names = x.sites.map((s) => short(s.url)), h = header(k, r, [k.t("compare.yours"), names[0]!]);
  const cell = (row: CompetitorResult["comparison"][number], i: number) => { const m = x.sites[i]!.scan?.metrics.find((y) => y.key === row.metricKey); return m ? valueText(k, m) : { text: k.t("reasons.site_failed"), na: true }; };
  const behind = x.comparison.filter((c) => c.values[0] !== null && c.best.length > 0 && !c.best.includes(0));
  const jobError = (c: string | null) => k.t(`jobErrors.${c && ["HOST_NOT_FOUND", "ROBOTS_DISALLOWED", "TIMEOUT", "CONNECTION_REFUSED", "TOO_MANY_REDIRECTS", "UNSAFE_REDIRECT", "BAD_RESPONSE"].includes(c) ? c : c?.startsWith("BLOCKED") ? "BLOCKED" : "CONNECTION"}`);
  // A check counts when at least two pages were measured; no marked best means everyone was equal.
  const fair = x.comparison.filter((c) => c.values[0] !== null && c.values.filter((v) => v !== null).length >= 2), ahead = fair.filter((c) => !c.best.length || c.best.includes(0)).length, share = fair.length ? Math.round((100 * ahead) / fair.length) : null, lvl: Level = share === null ? "none" : share >= 75 ? "good" : share >= 40 ? "fair" : "poor";
  const group = (key: string, max?: number, note?: string) => { const c = x.comparison.find((r) => r.metricKey === key); return c && c.values.some((v) => v !== null) ? [{ label: metricLabel(k, key), max, note, values: c.values.map((v, i) => ({ value: typeof v === "number" ? v : null, text: cell(c, i).text })) }] : []; };
  const scores = ["lab.performance", "lab.accessibility", "lab.best_practices", "lab.seo"].flatMap((m) => group(m, 100)), speed = ["lab.lcp", "lab.tbt", "http.ttfb"].flatMap((m) => group(m, undefined, k.t("charts.lowerBetter")));
  const charts = [[k.t("report.scores"), scores], [k.t("charts.speed"), speed]] as const;
  return { ...h, hero: { type: "ring", value: share, text: share === null ? "–" : `${k.number(ahead)}/${k.number(fair.length)}`, label: k.t("charts.ahead"), level: lvl, status: statusText(k, lvl) }, sections: [
    ...charts.filter(([, g]) => g.length).map(([title, groups]) => ({ title, blocks: [{ type: "chart" as const, chart: { type: "compare" as const, series: names, groups: [...groups] } }] })),
    { title: k.t("compare.sites"), blocks: [{ type: "table", caption: k.t("compare.sites"), head: [k.t("compare.site"), k.t("common.status"), k.t("report.measured"), k.t("report.coverage")], rows: x.sites.map((s) => ({ header: s.url, cells: [{ text: s.scan ? k.t(`jobStatus.${s.status}`) : jobError(s.errorCode), na: !s.scan }, s.scan ? { text: s.cached ? k.t("compare.stored", { date: k.date(s.scan.measuredAt, true) }) : k.date(s.scan.measuredAt, true) } : { text: k.t("common.unavailable"), na: true }, s.scan ? { text: `${k.number(s.scan.coverage.measured)}/${k.number(s.scan.coverage.total)}` } : { text: k.t("common.unavailable"), na: true }] })) }] },
    { title: k.t("compare.table"), blocks: [{ type: "text", text: k.t("compare.bestNote") }, { type: "table", caption: k.t("compare.table"), head: [k.t("report.check"), ...names], rows: x.comparison.map((c) => ({ header: metricLabel(k, c.metricKey), cells: x.sites.map((_, i) => { const v = cell(c, i); return c.best.includes(i) ? { text: k.t("compare.best", { value: v.text }), best: true } : v; }) })) }] },
    { title: k.t("compare.differences"), blocks: [!x.sites[0]!.scan ? { type: "text", text: k.t("compare.primaryMissing") } : !behind.length ? { type: "text", text: k.t("compare.noDifferences") } : { type: "items", items: behind.map((c) => ({ title: metricLabel(k, c.metricKey), body: k.t("compare.difference", { yours: cell(c, 0).text, best: cell(c, c.best[0]!).text, site: c.best.map((b) => names[b]).join(", ") }) })) }] },
    ...(x.findings.length ? [{ title: k.t("compare.todo"), blocks: [findingBlock(k, x.findings)] }] : []),
    limitations(k, x.limitations),
  ] };
}
