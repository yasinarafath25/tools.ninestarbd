import type { Finding, Metric, WebsiteResult } from "@contracts";
import type { Art, Block, Cell, Chart, Hero, Kit, Level, ReportDoc, ReportView, Scene, Section } from "@/lib/report/types";

/** Lighthouse's own bands for its 0 to 100 scores. */
export const scoreLevel = (n: number | null): Level => (n === null ? "none" : n >= 90 ? "good" : n >= 50 ? "fair" : "poor");
export const statusText = (k: Kit, l: Level) => k.t(l === "none" ? "common.unavailable" : `charts.${l}`);
export const SEVERITY_COLOR = { critical: "#e0344c", high: "#f0803c", medium: "#e9b23f", low: "#4f9fd8", info: "#9fb3aa" } as const;
/** Google's published limits for a good and a poor experience, in the metric's own unit. */
const SPEED: [key: string, max: number, good: number, poor: number][] = [["lab.lcp", 6000, 2500, 4000], ["lab.tbt", 900, 200, 600], ["lab.cls", 0.4, 0.1, 0.25], ["http.ttfb", 2700, 800, 1800]];
const CHECKS = ["http.https", "http.upgrade", "tls.valid", "page.viewport", "page.indexable", "sec.hsts", "sec.csp", "sec.frame", "sec.nosniff", "sec.referrer", "sec.permissions"];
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
const SCENE: Record<string, Scene> = {
  tls_invalid: "lock", no_https: "lock", no_upgrade: "lock", hsts: "lock", tls_expiring: "calendar", http_error: "error", noindex: "search", title_missing: "search", title_length: "length", description_missing: "search", description_length: "length", canonical_missing: "search",
  h1_missing: "heading", h1_multiple: "headings", heading_skips: "levels", alt_missing: "image", lang_missing: "language", viewport_missing: "phone", redirects: "hops", csp: "shield", frame: "frame", nosniff: "file", referrer: "leak", permissions: "camera",
};
const speedOf = (key: string, v: number | null) => { const s = SPEED.find((x) => x[0] === key); return s && { max: Math.max(s[1], (v ?? 0) * 1.1), good: s[2], poor: s[3], level: (v === null ? "none" : v <= s[2] ? "good" : v <= s[3] ? "fair" : "poor") as Level }; };
const unitOf = (key: string) => (key === "lab.cls" ? null : "ms") as Metric["unit"];
const timeText = (k: Kit, key: string, value: number) => valueText(k, { key, value, unit: unitOf(key), unavailableReason: null }).text;
export const findingTitle = (k: Kit, f: Pick<Finding, "key" | "metricKey" | "params">) => k.t(`findings.${f.key}.title`, { ...f.params, ...(typeof f.params.ms === "number" ? { time: timeText(k, f.metricKey, f.params.ms) } : {}) });
export function findingArt(k: Kit, f: Finding): Art {
  const p = f.params, n = (x: unknown) => (typeof x === "number" ? x : null), v = n(p.ms) ?? n(p.value), s = speedOf(f.metricKey, v), score = n(p.score), count = n(p.count) ?? n(p.length) ?? n(p.days), checked = n(p.checked);
  if (s && v !== null) return { type: "meter", value: v, text: timeText(k, f.metricKey, v), ...s, status: statusText(k, s.level), hint: k.t("charts.goodUpTo", { value: timeText(k, f.metricKey, s.good) }) };
  if (score !== null) return { type: "ring", value: score, text: k.number(score), level: scoreLevel(score), status: statusText(k, scoreLevel(score)) };
  if (f.key === "broken_links" && count !== null && checked !== null && checked >= count && checked <= 40) return { type: "dots", bad: count, total: checked, text: `${k.number(count)} / ${k.number(checked)}` };
  return { type: "scene", scene: SCENE[f.key] ?? "error", figure: count !== null ? k.number(count) : n(p.status) !== null ? String(p.status) : undefined };
}
export const findingBlock = (k: Kit, fs: Finding[]): Block => (!fs.length ? { type: "text", text: k.t("report.noFindings") } : { type: "items", items: fs.map((f) => ({
  title: findingTitle(k, f), art: findingArt(k, f), tag: { tone: f.severity, label: k.t(`severity.${f.severity}`) }, body: k.t(`findings.${f.key}.why`),
  action: { label: k.t("report.action"), text: k.t(f.recommendation) }, evidence: { label: k.t("report.evidence"), lines: f.evidence } })) });

export function websiteDoc(k: Kit, r: ReportView): ReportDoc {
  const x = r.result as WebsiteResult, h = header(k, r, [k.t("report.source"), x.finalUrl ?? x.url]);
  const lab = x.metrics.filter((m) => /^lab\.(performance|accessibility|best_practices|seo)$/.test(m.key));
  const of = (key: string) => x.metrics.find((m) => m.key === key), num = (m?: Metric) => (typeof m?.value === "number" ? m.value : null);
  const count = (s: Finding["severity"]) => x.findings.filter((f) => f.severity === s).length, severities = (["critical", "high", "medium", "low", "info"] as const).filter((s) => count(s));
  const hero: Hero = { type: "donut", center: k.number(x.findings.length), centerLabel: k.t("charts.findings"), slices: severities.map((s) => ({ label: k.t(`severity.${s}`), value: count(s), text: k.number(count(s)), color: SEVERITY_COLOR[s] })) };
  const speed: Chart = { type: "meters", rows: SPEED.flatMap(([key, , good]) => { const m = of(key); if (!m) return []; const v = num(m), s = speedOf(key, v)!; return [{ label: metricLabel(k, key), value: v, text: valueText(k, m).text, ...s, status: statusText(k, s.level), hint: k.t("charts.goodUpTo", { value: valueText(k, { ...m, value: good, unavailableReason: null }).text }) }]; }) };
  const checks: Chart = { type: "checks", items: CHECKS.flatMap((key) => { const m = of(key); return m ? [{ label: metricLabel(k, key), level: m.value === null ? ("none" as const) : m.value ? ("good" as const) : ("poor" as const), text: valueText(k, m).text }] : []; }) };
  return { ...h, hero, meta: [...h.meta, [k.t("report.coverage"), k.t("report.coverageOf", { measured: k.number(x.coverage.measured), total: k.number(x.coverage.total) })]], sections: [
    { title: k.t("report.scores"), blocks: [{ type: "chart", chart: { type: "gauges", items: lab.map((m) => { const v = num(m), level = scoreLevel(v); return { label: metricLabel(k, m.key), value: v, text: v === null ? "–" : k.number(v), level, status: v === null ? valueText(k, m).text : statusText(k, level) }; }) } }] },
    { title: k.t("charts.speed"), blocks: [{ type: "chart", chart: speed }] },
    { title: k.t("charts.safety"), blocks: [{ type: "chart", chart: checks }] },
    { title: k.t("report.findings"), blocks: [findingBlock(k, x.findings)] },
    { title: k.t("report.allChecks"), blocks: [{ type: "table", caption: k.t("report.allChecks"), head: [k.t("report.check"), k.t("report.result")], rows: x.metrics.map((m) => ({ header: metricLabel(k, m.key), cells: [valueText(k, m)] })) }] },
    limitations(k, x.limitations),
  ] };
}
