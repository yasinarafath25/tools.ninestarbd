import type { ProposalContent, ProposalTotals } from "@contracts";
import { divRound } from "../cost-calculator/engine";

export const MAX_TOTAL = 1_000_000_000_000n;
export class TotalsError extends Error { constructor(readonly field: string, readonly reason: "too_large" | "discount_exceeds_subtotal") { super(reason); } }
/** Subtotal, then discount, then tax on what remains. Every step is a whole number of minor units. */
export function totals(p: ProposalContent["pricing"]): ProposalTotals {
  const subtotal = p.lines.reduce((s, l) => s + BigInt(l.quantity) * BigInt(l.unitMinor), 0n);
  if (subtotal > MAX_TOTAL) throw new TotalsError("content.pricing.lines", "too_large");
  const discount = p.discount.type === "none" ? 0n : p.discount.type === "percent" ? divRound(subtotal * BigInt(p.discount.bps), 10_000n) : BigInt(p.discount.minor);
  if (discount > subtotal) throw new TotalsError("content.pricing.discount", "discount_exceeds_subtotal");
  const tax = divRound((subtotal - discount) * BigInt(p.tax.bps), 10_000n), total = subtotal - discount + tax;
  if (total > MAX_TOTAL) throw new TotalsError("content.pricing.lines", "too_large");
  return { subtotalMinor: Number(subtotal), discountMinor: Number(discount), taxMinor: Number(tax), totalMinor: Number(total) };
}
export const emptyContent = (): ProposalContent => ({ schemaVersion: 1, problem: "", scope: [], exclusions: [], deliverables: [], milestones: [], pricing: { lines: [], discount: { type: "none" }, tax: { label: "", bps: 0 } }, paymentTerms: "", validUntil: null });
