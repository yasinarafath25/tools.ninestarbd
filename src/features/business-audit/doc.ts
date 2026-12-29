import type { BusinessResult } from "@contracts";
import { formatMoney } from "@/lib/money/format";
import type { Kit, ReportDoc, ReportView } from "@/lib/report/types";
import { header, limitations } from "../website-audit/doc";

const TONE = { high: "high", medium: "medium", low: "low" } as const;
export function businessDoc(k: Kit, r: ReportView): ReportDoc {
  const x = r.result as BusinessResult, i = r.input as { industry: string; region: string; size?: string };
  const pct = (n: number | null) => (n === null ? { text: k.t("common.unavailable"), na: true } : { text: k.number(n / 100, { style: "percent" }) });
  const score = (n: number | null) => (n === null ? { text: k.t("common.unavailable"), na: true } : { text: k.t("report.outOf", { score: k.number(n) }) });
  const h = header(k, r, [k.t("business.industry"), k.t(`business.industries.${i.industry}`)]);
  h.meta.splice(1, 0, [k.t("business.region"), k.t(`business.regions.${i.region}`)], ...(i.size ? [[k.t("business.size"), k.t(`business.sizes.${i.size}`)] as [string, string]] : []));
  return { ...h, notices: [...h.notices, ...(x.scoreUnavailableReason ? [k.t(`business.${x.scoreUnavailableReason}`)] : [])], sections: [
    { title: k.t("business.score"), blocks: [{ type: "stats", items: [{ label: k.t("business.score"), value: score(x.score).text, na: x.score === null }, { label: k.t("business.coverageCol"), value: pct(x.coveragePercent).text, na: x.coveragePercent === null }] }] },
    { title: k.t("business.byArea"), blocks: [{ type: "table", caption: k.t("business.byArea"), head: [k.t("business.area"), k.t("business.score"), k.t("business.coverageCol")], rows: x.domains.map((d) => ({ header: k.t(`business.domains.${d.domain}`), cells: [score(d.score), pct(d.coverage)] })) }] },
    { title: k.t("business.next"), blocks: [x.recommendations.length ? { type: "items", items: x.recommendations.map((c) => ({
      title: k.t(`business.solutions.${c.solution}.t`), tag: { tone: TONE[c.priority], label: k.t(`business.priority.${c.priority}`) }, body: `${k.t(`business.solutions.${c.solution}.b`)}\n${c.estimate ? k.t("business.priceRange", { low: formatMoney(c.estimate.lowMinor, c.estimate.currency, k.locale), high: formatMoney(c.estimate.highMinor, c.estimate.currency, k.locale) }) : k.t("business.noPrice")}`,
      evidence: { label: k.t("business.because"), lines: c.because.map((b) => `${k.t(`business.q.${b.question}`)}: ${k.t(`business.levels.${b.answer}`)}`) } })) } : { type: "text", text: k.t("business.none") }] },
    { title: k.t("business.answers"), blocks: [{ type: "table", caption: k.t("business.answers"), head: [k.t("business.statement"), k.t("business.answer")], rows: Object.entries(x.answers).map(([q, a]) => ({ header: k.t(`business.q.${q}`), cells: [{ text: k.t(`business.levels.${a}`), na: typeof a !== "number" }] })) }] },
    limitations(k, x.limitations),
  ] };
}
