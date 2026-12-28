import { z } from "zod";
import { LocaleSchema, requiredText, text } from "./common";

export const Credentials = z.strictObject({ email: z.email().max(254).transform((e) => e.toLowerCase()), password: z.string().min(10).max(128) });
export const ProfilePatch = z.strictObject({ displayName: text(120).optional(), locale: LocaleSchema.optional() });
export const DeleteAccount = z.strictObject({ password: z.string().min(1).max(128), confirm: z.literal(true) });
export const LEAD_CONSENT_VERSION = "contact-1.0";
export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "WON", "LOST"] as const;
export const LeadRequest = z.strictObject({
  name: requiredText(120), email: z.email().max(254), business: text(160).default(""), message: text(4000).default(""),
  reportId: z.uuid().optional(), consent: z.literal(true), consentVersion: z.literal(LEAD_CONSENT_VERSION),
});
export const LeadPatch = z.strictObject({ status: z.enum(LEAD_STATUSES).optional(), assignedTo: z.uuid().nullable().optional() });
export const NoteRequest = z.strictObject({ note: requiredText(4000) });
