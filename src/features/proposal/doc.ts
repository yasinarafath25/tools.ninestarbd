import type { Currency, ProposalContent, ProposalTotals } from "@contracts";
import { formatMoney } from "@/lib/money/format";
import { shares } from "../cost-calculator/doc";
import type { Kit, ReportDoc, Section } from "@/lib/report/types";

export interface ProposalDocInput { title: string; client: { name: string; company: string }; revisionNo: number; publishedAt: string | null; currency: Currency; content: ProposalContent; totals: ProposalTotals }
export function proposalDoc(k: Kit, p: ProposalDocInput): ReportDoc {
  const c = p.content, money = (n: number) => formatMoney(n, p.currency, k.locale), pct = (bps: number) => k.number(bps / 10_000, { style: "percent", maximumFractionDigits: 2 });
  const list = (key: string, items: string[]): Section[] => (items.length ? [{ title: k.t(`proposal.${key}`), blocks: [{ type: "list", items }] }] : []), text = (key: string, v: string): Section[] => (v ? [{ title: k.t(`proposal.${key}`), blocks: [{ type: "text", text: v }] }] : []);
  const sum = (label: string, n: number) => ({ header: label, cells: [{ text: "" }, { text: "" }, { text: money(n) }] });
  const split = shares(k, c.pricing.lines.map((l) => ({ label: l.label, value: l.quantity * l.unitMinor })), money, k.t("charts.parts")), weeks = c.milestones.reduce((s, m) => s + m.weeks, 0);
  return {
    hero: { type: "plaque", label: k.t("proposal.total"), lines: [money(p.totals.totalMinor)], note: weeks ? `${k.number(weeks)} ${k.t("proposal.weeks")}` : undefined },
    brand: `${k.t("brand.name")} · ${k.t("brand.product")}`, title: p.title,
    meta: [[k.t("proposal.preparedFor"), [p.client.name, p.client.company].filter(Boolean).join(", ")], [k.t("proposal.revision"), k.number(p.revisionNo)], [k.t("proposal.published"), p.publishedAt ? k.date(p.publishedAt) : k.t("proposal.status.draft")], ...(c.validUntil ? [[k.t("proposal.validUntil"), k.date(`${c.validUntil}T00:00:00Z`)] as [string, string]] : [])],
    notices: p.publishedAt ? [] : [k.t("proposal.draftNotice")],
    sections: [
      ...text("problem", c.problem), ...list("scope", c.scope), ...list("deliverables", c.deliverables), ...list("exclusions", c.exclusions),
      ...(c.milestones.length ? [{ title: k.t("proposal.milestones"), blocks: [...(weeks ? [{ type: "chart" as const, chart: { type: "timeline" as const, rows: c.milestones.map((m) => ({ label: m.title, length: m.weeks, text: `${k.number(m.weeks)} ${k.t("proposal.weeks")}` })) } }] : []), { type: "table" as const, caption: k.t("proposal.milestones"), head: [k.t("proposal.milestone"), k.t("proposal.weeks")], rows: c.milestones.map((m) => ({ header: m.title, cells: [{ text: k.number(m.weeks) }] })) }] }] : []),
      { title: k.t("proposal.pricing"), blocks: [...(split ? [{ type: "chart" as const, chart: split }] : []), { type: "table", caption: k.t("proposal.pricing"), head: [k.t("proposal.lineLabel"), k.t("proposal.quantity"), k.t("proposal.unitPrice"), k.t("proposal.amount")],
        rows: c.pricing.lines.map((l) => ({ header: l.label, cells: [{ text: k.number(l.quantity) }, { text: money(l.unitMinor) }, { text: money(l.quantity * l.unitMinor) }] })),
        foot: [sum(k.t("proposal.subtotal"), p.totals.subtotalMinor), ...(p.totals.discountMinor ? [sum(k.t("proposal.discount") + (c.pricing.discount.type === "percent" ? ` (${pct(c.pricing.discount.bps)})` : ""), -p.totals.discountMinor)] : []), ...(c.pricing.tax.bps ? [sum(`${c.pricing.tax.label || k.t("proposal.tax")} (${pct(c.pricing.tax.bps)})`, p.totals.taxMinor)] : []), sum(k.t("proposal.total"), p.totals.totalMinor)] }] },
      ...text("paymentTerms", c.paymentTerms),
    ],
  };
}
