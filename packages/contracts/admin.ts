import { z } from "zod";
import { CurrencySchema, requiredText } from "./common";
export const CONFIG_KINDS = ["rate-cards", "business-rules", "templates"] as const;
export type ConfigKind = (typeof CONFIG_KINDS)[number];
export const ConfigCreate = z.strictObject({ version: z.string().regex(/^[\w.-]{1,60}$/), config: z.unknown(), baseCurrency: CurrencySchema.optional() });
export const ConfigPatch = z.strictObject({ config: z.unknown(), expectedUpdatedAt: z.iso.datetime() });
export const ConfigPublish = z.strictObject({ expectedUpdatedAt: z.iso.datetime(), ownerApproved: z.boolean().default(false) });
export const FxCreate = z.strictObject({ base: CurrencySchema, quote: CurrencySchema, rate: z.string().regex(/^\d{1,12}(\.\d{1,8})?$/).refine((r) => Number(r) > 0), effectiveAt: z.iso.datetime(), sourceLabel: requiredText(200) }).refine((f) => f.base !== f.quote, { path: ["quote"], message: "same currency" });
