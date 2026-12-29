import type { Locale } from "@contracts";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { formatMoney } from "@/lib/money/format";
import { ChartView, REST, Ring, SERIES, Status } from "@/lib/report/charts";
import { makeKit } from "@/lib/report/kit";
import type { Block, Chart, Kit, Level } from "@/lib/report/types";
import { BlockView } from "@/lib/report/view";
import type { ToolKey } from "@/lib/tools";

const usd = (k: Kit, n: number) => formatMoney(n * 100, "USD", k.locale);
const bar = (k: Kit, domain: string, value: number | null, level: Level) => ({ label: k.t(`business.domains.${domain}`), value, text: value === null ? k.t("common.unavailable") : k.number(value), level, status: value === null ? undefined : k.t(`charts.${level}`) });
const span = (k: Kit, label: string, low: number, high: number) => ({ label, low, high, text: k.t("estimate.range", { low: usd(k, low), high: usd(k, high) }) });
const chart = (c: Chart): Block => ({ type: "chart", chart: c });
/** Invented values. The heading and note above them say so on every page. */
const DEMOS: Record<ToolKey, (k: Kit) => Block> = {
  website: (k) => chart({ type: "gauges", items: ([["lab_performance", 62, "fair"], ["lab_accessibility", 94, "good"], ["lab_best_practices", 78, "fair"], ["lab_seo", 41, "poor"]] as const).map(([m, v, level]) => ({ label: k.t(`metrics.${m}`), value: v, text: k.number(v), level, status: k.t(`charts.${level}`) })) }),
  business: (k) => chart({ type: "bars", rows: [bar(k, "website", 83, "good"), bar(k, "sales", 58, "fair"), bar(k, "accounting", 25, "poor"), bar(k, "inventory", null, "none")] }),
  calculator: (k) => chart({ type: "ranges", max: 2400, rows: [span(k, k.t("estimate.types.website"), 600, 1500), span(k, k.t("estimate.features.booking"), 900, 2400), span(k, k.t("estimate.line.language"), 150, 420)] }),
  competitor: (k) => chart({ type: "compare", series: ["yours.example", "other.example"], groups: [["lab_performance", 62, 91], ["lab_accessibility", 88, 74]].map(([m, a, b]) => ({ label: k.t(`metrics.${m}`), max: 100, values: [a, b].map((v) => ({ value: v as number, text: k.t("report.outOf", { score: k.number(v as number) }) })) })) }),
  proposal: (k) => chart({ type: "donut", center: k.number(4), centerLabel: k.t("charts.parts"), slices: ([[k.t("estimate.types.website"), 1200], [k.t("estimate.features.booking"), 800], [k.t("estimate.features.cms"), 450], [k.t("estimate.line.language"), 250]] as const).map(([label, v], i) => ({ label, value: v, text: usd(k, v), color: SERIES[i] ?? REST })) }),
};
const kit = async () => makeKit((await getLocale()) as Locale, await getMessages());
const Label = async () => { const t = await getTranslations("tools"); return <><strong className="rounded-full border border-warn bg-warn-tint px-3 py-0.5 text-ink">{t("demo")}</strong> <span>{t("demoNote")}</span></>; };
export async function Demo({ tool }: { tool: ToolKey }) {
  const t = await getTranslations("tools"), k = await kit();
  return <section aria-labelledby="demo" className="mt-14"><h2 id="demo" className="text-xl">{t("exampleTitle")}</h2><p className="mb-5 mt-2 text-muted"><Label /></p><div className="rd"><BlockView b={DEMOS[tool](k)} /></div></section>;
}
/** A small floating report for the home page, labelled as an invented example. */
export async function HeroPreview() {
  const k = await kit();
  return (
    <figure className="hero-preview rd"><div className="rd-panel grid gap-5"><div className="flex flex-wrap items-center justify-center gap-6"><Ring value={72} level="fair" size={156}><b>{k.number(72)}</b><span>{k.t("charts.of100")}</span></Ring><div className="grid justify-items-start gap-2"><strong className="text-lg text-ink">{k.t("business.score")}</strong><Status level="fair" text={k.t("charts.fair")} /></div></div>
      <ChartView c={{ type: "bars", rows: [bar(k, "website", 88, "good"), bar(k, "sales", 61, "fair"), bar(k, "security", 34, "poor")] }} /></div><figcaption className="mt-5 text-center text-sm text-[#d5e6dd]"><Label /></figcaption></figure>
  );
}
