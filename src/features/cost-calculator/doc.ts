import type { EstimateResult } from "@contracts";
import { formatMoney } from "@/lib/money/format";
import type { Kit, ReportDoc, ReportView } from "@/lib/report/types";
import { header, limitations } from "../website-audit/doc";

export function lineLabel(k: Kit, key: string) {
  const [kind, name] = key.split(".");
  if (kind === "type") return k.t("estimate.line.base", { name: k.t(`estimate.types.${name}`) });
  if (kind === "design") return k.t("estimate.line.design", { name: k.t(`estimate.designs.${name}`) });
  return kind === "feature" ? k.t(`estimate.features.${name}`) : k.t(`estimate.line.${kind}`);
}
export function estimateDoc(k: Kit, r: ReportView): ReportDoc {
  const x = r.result as EstimateResult, c = x.rateCard.config, money = (n: number) => formatMoney(n, x.currency, k.locale), base = (n: number) => formatMoney(n, x.rateCard.baseCurrency, k.locale);
  const range = (v: { low: number; high: number }) => k.t("estimate.range", { low: money(v.low), high: money(v.high) }), pct = (b: number) => k.number(b / 10_000, { style: "percent", maximumFractionDigits: 1 });
  const row = (label: string, v: { low: number; high: number }, h = "") => ({ header: label, cells: [{ text: h }, { text: money(v.low) }, { text: money(v.high) }] });
  const h = header(k, r, [k.t("estimate.typeTitle"), k.t(`estimate.types.${r.title}`)]);
  return { ...h, notices: [...h.notices, ...(x.rateCard.ownerApproved ? [] : [k.t("limitations.provisional_rates")])], sections: [
    { title: k.t("estimate.total"), blocks: [{ type: "stats", items: [{ label: k.t("estimate.total"), value: range(x.total) }, { label: k.t("estimate.timeline"), value: k.t("estimate.weeks", { low: k.number(x.weeks.low), high: k.number(x.weeks.high) }) }] }] },
    { title: k.t("estimate.breakdown"), blocks: [{ type: "table", caption: k.t("estimate.breakdown"), head: [k.t("estimate.item"), k.t("estimate.hours"), k.t("estimate.low"), k.t("estimate.high")],
      rows: x.lines.map((l) => row(lineLabel(k, l.key) + (l.quantity > 1 ? ` × ${k.number(l.quantity)}` : ""), l.amount, `${k.number(l.hours.low)}–${k.number(l.hours.high)}`)),
      foot: [row(k.t("estimate.subtotal"), x.subtotal, `${k.number(x.hours.low)}–${k.number(x.hours.high)}`), row(k.t("estimate.contingency", { low: pct(c.contingencyBps.low), high: pct(c.contingencyBps.high) }), x.contingency), row(k.t("estimate.totalRow"), x.total)] }] },
    { title: k.t("estimate.recurring"), blocks: [{ type: "text", text: x.recurringMonthly ? `${k.t("estimate.monthly")}: ${range(x.recurringMonthly)}` : k.t("estimate.noRecurring") }] },
    { title: k.t("estimate.basis"), blocks: [{ type: "list", items: [k.t("estimate.rateLine", { low: base(c.hourlyRateMinor.low), high: base(c.hourlyRateMinor.high), version: x.rateCard.version }), k.t("estimate.capacityLine", { hours: k.number(c.weeklyCapacityHours) }), ...(x.fx ? [k.t("estimate.fxLine", { base: x.fx.base, quote: x.fx.quote, rate: k.number(Number(x.fx.rate), { maximumFractionDigits: 8 }), date: k.date(x.fx.effectiveAt), source: x.fx.sourceLabel })] : [])] }] },
    { title: k.t("estimate.assumptionsTitle"), blocks: [{ type: "list", items: x.assumptions.map((a) => k.t(`estimate.assumptions.${a}`)) }] }, { title: k.t("estimate.exclusionsTitle"), blocks: [{ type: "list", items: x.exclusions.map((a) => k.t(`estimate.exclusions.${a}`)) }] },
    limitations(k, x.limitations),
  ] };
}
