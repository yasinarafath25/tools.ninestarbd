import { z } from "zod";
import { CurrencySchema, requiredText } from "./common";
export const CONFIG_KINDS = ["rate-cards", "business-rules", "templates"] as const;
export type ConfigKind = (typeof CONFIG_KINDS)[number];
export const ConfigCreate = z.strictObject({ version: z.string().regex(/^[\w.-]{1,60}$/), config: z.unknown(), baseCurrency: CurrencySchema.optional() });
export const ConfigPatch = z.strictObject({ config: z.unknown(), expectedUpdatedAt: z.iso.datetime() });
export const ConfigPublish = z.strictObject({ expectedUpdatedAt: z.iso.datetime(), ownerApproved: z.boolean().default(false) });
export const FxCreate = z.strictObject({ base: CurrencySchema, quote: CurrencySchema, rate: z.string().regex(/^\d{1,12}(\.\d{1,8})?$/).refine((r) => Number(r) > 0), effectiveAt: z.iso.datetime(), sourceLabel: requiredText(200) }).refine((f) => f.base !== f.quote, { path: ["quote"], message: "same currency" });
export const TOOL_KEYS = ["website", "business", "calculator", "competitor", "proposal"] as const;
const perHour = z.number().int().min(1).max(1000), days = z.number().int().min(1).max(3650), line = z.string().trim().max(300);
export const GeneralSettings = z.strictObject({
  scansAnonymous: perHour, scansUser: perHour, retentionLeadDays: days, retentionLogDays: days,
  closedTools: z.array(z.enum(TOOL_KEYS)).max(5).refine((t) => new Set(t).size === t.length, "duplicate"),
  announcement: z.strictObject({ en: line, bn: line, ar: line }),
});
export type GeneralSettings = z.infer<typeof GeneralSettings>;
/** `pagespeedKey`: a new key, null to forget the stored one, or left out to keep it. It is never sent back. */
export const SettingsPatch = GeneralSettings.partial().extend({ pagespeedKey: z.string().trim().regex(/^[\w-]{20,120}$/).nullable().optional() });
