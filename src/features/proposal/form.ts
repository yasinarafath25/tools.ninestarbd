import type { Currency, ProposalContent } from "@contracts";
import { parseMoney, toInput } from "@/lib/money/format";
import { emptyContent, totals } from "./totals";
import type { ProposalView } from "./types";

/** What the person typed. Amounts stay text until they are valid, so nothing is silently changed. */
export interface Form { title: string; currency: Currency; problem: string; scope: string; deliverables: string; exclusions: string; milestones: { title: string; weeks: string }[]; lines: { label: string; quantity: string; unit: string }[]; discountType: "none" | "percent" | "amount"; discount: string; taxLabel: string; tax: string; paymentTerms: string; validUntil: string }
export const toForm = (p: ProposalView): Form => {
  const src = p.draft ?? p.revisions[0], c = src?.content ?? emptyContent(), cur = src?.currency ?? "USD", d = c.pricing.discount;
  return { title: p.title, currency: cur, problem: c.problem, scope: c.scope.join("\n"), deliverables: c.deliverables.join("\n"), exclusions: c.exclusions.join("\n"), milestones: c.milestones.map((m) => ({ title: m.title, weeks: String(m.weeks) })), lines: c.pricing.lines.map((l) => ({ label: l.label, quantity: String(l.quantity), unit: toInput(l.unitMinor, cur) })), discountType: d.type, discount: d.type === "percent" ? String(d.bps / 100) : d.type === "amount" ? toInput(d.minor, cur) : "", taxLabel: c.pricing.tax.label, tax: c.pricing.tax.bps ? String(c.pricing.tax.bps / 100) : "", paymentTerms: c.paymentTerms, validUntil: c.validUntil ?? "" };
};
export const whole = (s: string) => (/^\d{1,5}$/.test(s.trim()) ? Number(s) : null);
const percent = (s: string) => { const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(s.trim()); const v = m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null; return v !== null && v <= 10_000 ? v : null; };
const items = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
/** Returns the content, or the ids of the fields that need attention. */
export function readForm(f: Form): { content: ProposalContent } | { bad: string[] } {
  const bad: string[] = [], need = <T,>(v: T | null, id: string, fallback: T): T => { if (v === null) { bad.push(id); return fallback; } return v; };
  const text = (v: string, id: string) => { if (!v.trim()) bad.push(id); return v.trim(); };
  const lines = f.lines.map((l, i) => ({ label: text(l.label, `line-${i}`), quantity: need(whole(l.quantity) || null, `qty-${i}`, 1), unitMinor: need(parseMoney(l.unit, f.currency), `unit-${i}`, 0) }));
  const milestones = f.milestones.map((m, i) => ({ title: text(m.title, `ms-${i}`), weeks: need(whole(m.weeks), `weeks-${i}`, 0) }));
  const discount: ProposalContent["pricing"]["discount"] = f.discountType === "none" ? { type: "none" } : f.discountType === "percent" ? { type: "percent", bps: need(percent(f.discount) || null, "discount", 1) } : { type: "amount", minor: need(parseMoney(f.discount, f.currency) || null, "discount", 1) };
  const content: ProposalContent = { schemaVersion: 1, problem: f.problem.trim(), scope: items(f.scope), deliverables: items(f.deliverables), exclusions: items(f.exclusions), milestones, pricing: { lines, discount, tax: { label: f.taxLabel.trim(), bps: f.tax.trim() ? need(percent(f.tax), "tax", 0) : 0 } }, paymentTerms: f.paymentTerms.trim(), validUntil: f.validUntil || null };
  if (!bad.length) try { totals(content.pricing); } catch { bad.push(f.discountType === "none" ? "unit-0" : "discount"); }
  return bad.length ? { bad } : { content };
}
