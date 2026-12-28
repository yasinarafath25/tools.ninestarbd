import { z } from "zod";
import { CurrencySchema, minor, requiredText, text } from "./common";

export const PROPOSAL_SCHEMA_VERSION = 1;
const list = z.array(requiredText(500)).max(40);
export const PriceLine = z.strictObject({ label: requiredText(200), quantity: z.number().int().min(1).max(10_000), unitMinor: minor });
export const ProposalContent = z.strictObject({
  schemaVersion: z.literal(PROPOSAL_SCHEMA_VERSION),
  problem: text(6000), scope: list, exclusions: list, deliverables: list,
  milestones: z.array(z.strictObject({ title: requiredText(200), weeks: z.number().int().min(0).max(260) })).max(30),
  pricing: z.strictObject({
    lines: z.array(PriceLine).max(50),
    discount: z.discriminatedUnion("type", [
      z.strictObject({ type: z.literal("none") }),
      z.strictObject({ type: z.literal("percent"), bps: z.number().int().min(1).max(10_000) }),
      z.strictObject({ type: z.literal("amount"), minor: minor.min(1) }),
    ]),
    /** Entered by the author. The product gives no tax advice. */
    tax: z.strictObject({ label: text(60), bps: z.number().int().min(0).max(10_000) }),
  }),
  paymentTerms: text(4000),
  validUntil: z.iso.date().nullable(),
});
export type ProposalContent = z.infer<typeof ProposalContent>;
export const ProposalTotals = z.object({ subtotalMinor: minor, discountMinor: minor, taxMinor: minor, totalMinor: minor });
export type ProposalTotals = z.infer<typeof ProposalTotals>;

export const ClientInput = z.strictObject({ name: requiredText(120), company: text(160).default(""), email: z.union([z.email().max(254), z.literal("")]).nullish().transform((v) => v || null) });
export const ProposalCreate = z.strictObject({ clientId: z.uuid(), title: requiredText(200), currency: CurrencySchema, templateId: z.uuid().optional() });
export const ProposalPatch = z.strictObject({
  title: requiredText(200).optional(), clientId: z.uuid().optional(), currency: CurrencySchema.optional(),
  content: ProposalContent.optional(), lockVersion: z.number().int().min(1),
});
export const ImportRequest = z.strictObject({ reportId: z.uuid(), pricing: z.enum(["low", "high", "none"]).default("none") });
export const ShareRequest = z.strictObject({ expiresAt: z.iso.datetime() });
export const AcceptRequest = z.strictObject({ name: requiredText(120), confirmed: z.literal(true) });
export const ACCEPT_TEXT_VERSION = "accept-1.0";
export const ProposalTemplate = ProposalContent.extend({ name: requiredText(120) });
