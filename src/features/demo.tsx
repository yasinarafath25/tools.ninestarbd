import type { Locale } from "@contracts";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { formatMoney } from "@/lib/money/format";
import { makeKit } from "@/lib/report/kit";
import type { Block, Kit } from "@/lib/report/types";
import { BlockView } from "@/lib/report/view";
import type { ToolKey } from "@/lib/tools";

const score = (k: Kit, n: number) => k.t("report.outOf", { score: k.number(n) });
/** Invented values. The heading and note above them say so on every page. */
const DEMOS: Record<ToolKey, (k: Kit) => Block> = {
  website: (k) => ({ type: "items", items: [{ title: k.t("findings.alt_missing.title", { count: 4 }), tag: { tone: "medium", label: k.t("severity.medium") }, body: k.t("findings.alt_missing.why"), action: { label: k.t("report.action"), text: k.t("findings.alt_missing.action") }, evidence: { label: k.t("report.evidence"), lines: ["/images/shop-front.jpg"] } }] }),
  business: (k) => ({ type: "table", caption: k.t("business.byArea"), head: [k.t("business.area"), k.t("business.score"), k.t("business.coverageCol")], rows: [["website", 58, 1], ["sales", 33, 1], ["inventory", null, 0.33]].map(([d, s, c]) => ({ header: k.t(`business.domains.${d}`), cells: [s === null ? { text: k.t("common.unavailable"), na: true } : { text: score(k, s as number) }, { text: k.number(c as number, { style: "percent" }) }] })) }),
  calculator: (k) => ({ type: "stats", items: [{ label: k.t("estimate.total"), value: k.t("estimate.range", { low: formatMoney(100000, "USD", k.locale), high: formatMoney(250000, "USD", k.locale) }) }, { label: k.t("estimate.timeline"), value: k.t("estimate.weeks", { low: k.number(2), high: k.number(4) }) }] }),
  competitor: (k) => ({ type: "table", caption: k.t("compare.table"), head: [k.t("report.check"), "yours.example", "other.example"], rows: [{ header: k.t("metrics.lab_performance"), cells: [{ text: score(k, 62) }, { text: k.t("compare.best", { value: score(k, 91) }), best: true }] }, { header: k.t("metrics.lab_lcp"), cells: [{ text: k.t("units.s", { n: k.number(3.4) }) }, { text: k.t("reasons.timeout"), na: true }] }] }),
  proposal: (k) => ({ type: "table", caption: k.t("proposal.pricing"), head: [k.t("proposal.lineLabel"), k.t("proposal.amount")], rows: [{ header: k.t("estimate.types.website"), cells: [{ text: formatMoney(120000, "USD", k.locale) }] }], foot: [{ header: k.t("proposal.total"), cells: [{ text: formatMoney(120000, "USD", k.locale) }] }] }),
};
export async function Demo({ tool }: { tool: ToolKey }) {
  const t = await getTranslations("tools"), k = makeKit((await getLocale()) as Locale, await getMessages());
  return <section aria-labelledby="demo" className="mt-14"><h2 id="demo" className="text-xl">{t("exampleTitle")}</h2><p className="mb-4 mt-1"><strong className="rounded border border-warn bg-warn-tint px-2 py-0.5">{t("demo")}</strong> <span className="text-muted">{t("demoNote")}</span></p><div className="rd"><BlockView b={DEMOS[tool](k)} /></div></section>;
}
