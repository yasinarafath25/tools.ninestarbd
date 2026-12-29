import { LOCALES, type ProposalContent, ProposalContent as Schema, ProposalTemplate } from "@contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATES } from "@/features/proposal/default-templates";
import { proposalDoc } from "@/features/proposal/doc";
import { readForm } from "@/features/proposal/form";
import { emptyContent, totals } from "@/features/proposal/totals";
import { messagesFor } from "@/i18n/messages";
import { parseMoney, toInput } from "@/lib/money/format";
import { makeKit } from "@/lib/report/kit";
import { ReportView } from "@/lib/report/view";

const pricing = (o: Partial<ProposalContent["pricing"]> = {}): ProposalContent["pricing"] => ({ lines: [{ label: "a", quantity: 3, unitMinor: 3333 }, { label: "b", quantity: 1, unitMinor: 1 }], discount: { type: "none" }, tax: { label: "VAT", bps: 0 }, ...o });
describe("totals (P03)", () => {
  it("discounts first, then taxes, rounding once per step", () => {
    expect(totals(pricing())).toEqual({ subtotalMinor: 10000, discountMinor: 0, taxMinor: 0, totalMinor: 10000 });
    expect(totals(pricing({ discount: { type: "percent", bps: 1255 }, tax: { label: "", bps: 750 } }))).toEqual({ subtotalMinor: 10000, discountMinor: 1255, taxMinor: 656, totalMinor: 9401 });
    expect(totals(pricing({ discount: { type: "amount", minor: 10000 }, tax: { label: "", bps: 1500 } })).totalMinor).toBe(0); expect(totals(pricing({ lines: [] })).totalMinor).toBe(0);
  });
  it("refuses a discount above the subtotal and totals beyond the safe limit", () => { expect(() => totals(pricing({ discount: { type: "amount", minor: 10001 } }))).toThrow("discount_exceeds_subtotal"); expect(() => totals(pricing({ lines: [{ label: "x", quantity: 10000, unitMinor: 1_000_000_000_000 }] }))).toThrow("too_large"); });
});
it("reads typed amounts strictly and round-trips them", () => {
  expect([["1500.50", "USD"], ["1,500", "BDT"], ["১৫০০.৫", "BDT"], ["١٢٫٣٤٥", "IQD"], ["0", "USD"], ["1.234", "IQD"]].map(([t, c]) => parseMoney(t!, c as "USD"))).toEqual([150050, 150000, 150050, 12345, 0, 1234]);
  for (const t of ["", "-1", "1.234", "1e5", "abc", "1.", "$5", "99999999999999"]) expect(parseMoney(t, "USD"), t).toBeNull();
  for (const [m, c] of [[150050, "USD"], [5, "USD"], [1234, "IQD"], [100, "BDT"], [0, "USD"]] as const) expect(parseMoney(toInput(m, c), c)).toBe(m);
});
it("schema refuses client-made totals, negative values and unknown fields", () => {
  const ok = (x: object) => Schema.safeParse({ ...emptyContent(), ...x }).success; expect(ok({})).toBe(true);
  for (const x of [{ total: 1 }, { pricing: { ...pricing(), totalMinor: 1 } }, { pricing: pricing({ lines: [{ label: "a", quantity: -1, unitMinor: 1 }] }) }, { pricing: pricing({ lines: [{ label: "a", quantity: 1, unitMinor: -1 }] }) }, { pricing: pricing({ tax: { label: "", bps: 10001 } }) }, { validUntil: "tomorrow" }, { scope: Array(41).fill("x") }]) expect(ok(x), JSON.stringify(x).slice(0, 60)).toBe(false);
  for (const t of DEFAULT_TEMPLATES) expect(ProposalTemplate.safeParse(t.config).success).toBe(true);
});
it("editor form names every field that needs attention", () => {
  const f = { title: "t", currency: "USD" as const, problem: "", scope: " a \n\n b", deliverables: "", exclusions: "", milestones: [{ title: "", weeks: "x" }], lines: [{ label: "", quantity: "0", unit: "1.999" }], discountType: "percent" as const, discount: "101", taxLabel: "", tax: "7.5", paymentTerms: "", validUntil: "" };
  expect(readForm(f)).toEqual({ bad: ["line-0", "qty-0", "unit-0", "ms-0", "weeks-0", "discount"] });
  expect(readForm({ ...f, milestones: [], lines: [{ label: "a", quantity: "2", unit: "10" }], discountType: "amount", discount: "5" })).toMatchObject({ content: { scope: ["a", "b"], pricing: { lines: [{ quantity: 2, unitMinor: 1000 }], discount: { type: "amount", minor: 500 }, tax: { bps: 750 } } } });
  expect(readForm({ ...f, milestones: [], lines: [{ label: "a", quantity: "1", unit: "1" }], discountType: "amount", discount: "5" })).toEqual({ bad: ["discount"] });
});
it.each(LOCALES)("document renders in %s and escapes what people typed", (l) => {
  const content: ProposalContent = { ...emptyContent(), problem: "<script>x</script>", scope: ["<mark>typed</mark>"], deliverables: ["d"], exclusions: ["e"], milestones: [{ title: "m", weeks: 2 }], pricing: pricing({ discount: { type: "percent", bps: 1000 }, tax: { label: "", bps: 1500 } }), paymentTerms: "p", validUntil: "2026-12-31" };
  const html = renderToStaticMarkup(<ReportView doc={proposalDoc(makeKit(l, messagesFor(l)), { title: "<i>T</i>", client: { name: "N", company: "" }, revisionNo: 1, publishedAt: null, currency: "IQD", content, totals: totals(content.pricing) })} />);
  expect(html).not.toMatch(/<script|<mark>|<i>/); expect(html).toContain("IQD");
});
