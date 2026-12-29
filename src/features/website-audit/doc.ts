import type { Finding, Metric, WebsiteResult } from "@contracts";
import type { Block, Cell, Kit, ReportDoc, ReportView, Section } from "@/lib/report/types";

export const metricLabel = (k: Kit, key: string) => k.t(`metrics.${key.replace(".", "_")}`);
export function valueText(k: Kit, m: Pick<Metric, "key" | "value" | "unit" | "unavailableReason">): Cell {
  if (m.value === null) return { text: k.t(`reasons.${m.unavailableReason}`), na: true };
  if (typeof m.value === "boolean") return { text: k.t(m.value ? "common.yes" : "common.no") };
  if (typeof m.value === "string") return m.value ? { text: m.value } : { text: k.t("report.empty") };
  switch (m.unit) {
    case "ms": return { text: m.value >= 1000 ? k.t("units.s", { n: k.number(m.value / 1000, { maximumFractionDigits: 1 }) }) : k.t("units.ms", { n: k.number(m.value) }) };
    case "bytes": return { text: k.t("units.kb", { n: k.number(m.value / 1024, { maximumFractionDigits: 1 }) }) };
    case "days": return { text: k.t("units.days", { n: k.number(m.value) }) };
    case "score": return { text: k.t("report.outOf", { score: k.number(m.value) }) };
    case "code": return { text: String(m.value) };
    default: return { text: k.number(m.value, { maximumFractionDigits: 3 }) };
  }
}
export const header = (k: Kit, r: ReportView, source: [string, string]): Pick<ReportDoc, "brand" | "title" | "notices"> & { meta: ReportDoc["meta"] } => ({
  brand: `${k.t("brand.name")} · ${k.t("brand.product")}`, title: k.t(`report.title.${r.kind}`),
  meta: [source, [k.t("report.created"), k.date(r.createdAt, true)], [k.t("report.method"), k.t(`report.sourceType.${r.sourceType}`)], [k.t("report.version"), r.engineVersion]],
  notices: [...(r.sourceType === "demo" ? [k.t("report.demoNotice")] : []), ...(r.status === "partial" ? [k.t("report.partialNotice")] : [])],
});
export const limitations = (k: Kit, keys: string[]): Section => ({ title: k.t("report.limitations"), blocks: [{ type: "list", items: keys.map((x) => k.t(`limitations.${x}`)) }] });
export const findingBlock = (k: Kit, fs: Finding[]): Block => (!fs.length ? { type: "text", text: k.t("report.noFindings") } : { type: "items", items: fs.map((f) => ({
  title: k.t(`findings.${f.key}.title`, f.params), tag: { tone: f.severity, label: k.t(`severity.${f.severity}`) }, body: k.t(`findings.${f.key}.why`),
  action: { label: k.t("report.action"), text: k.t(f.recommendation) }, evidence: { label: k.t("report.evidence"), lines: f.evidence } })) });

export function websiteDoc(k: Kit, r: ReportView): ReportDoc {
  const x = r.result as WebsiteResult, h = header(k, r, [k.t("report.source"), x.finalUrl ?? x.url]);
  const lab = x.metrics.filter((m) => /^lab\.(performance|accessibility|best_practices|seo)$/.test(m.key));
  return { ...h, meta: [...h.meta, [k.t("report.coverage"), k.t("report.coverageOf", { measured: k.number(x.coverage.measured), total: k.number(x.coverage.total) })]], sections: [
    { title: k.t("report.scores"), blocks: [{ type: "stats", items: lab.map((m) => { const v = valueText(k, m); return { label: metricLabel(k, m.key), value: v.text, na: v.na }; }) }] },
    { title: k.t("report.findings"), blocks: [findingBlock(k, x.findings)] },
    { title: k.t("report.allChecks"), blocks: [{ type: "table", caption: k.t("report.allChecks"), head: [k.t("report.check"), k.t("report.result")], rows: x.metrics.map((m) => ({ header: metricLabel(k, m.key), cells: [valueText(k, m)] })) }] },
    limitations(k, x.limitations),
  ] };
}
