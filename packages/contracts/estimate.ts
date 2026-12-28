import { z } from "zod";
import { CurrencySchema, LocaleSchema, minor } from "./common";

export const PROJECT_TYPES = ["website", "ecommerce", "mobile", "custom"] as const;
export type ProjectType = (typeof PROJECT_TYPES)[number];
export const PLATFORMS = ["web", "android", "ios"] as const;
export const DESIGN_LEVELS = ["template", "custom", "premium"] as const;
export const COMPLEXITIES = ["simple", "standard", "complex"] as const;
export const MAINTENANCE = ["none", "basic", "active"] as const;
export const FEATURES = ["cms", "blog", "contact_forms", "accounts", "catalog", "cart_checkout", "payments", "booking", "inventory", "pos", "crm", "reports", "notifications", "chat", "search", "roles", "file_uploads", "offline", "maps"] as const;
export type Feature = (typeof FEATURES)[number];

export const EstimateRequest = z.strictObject({
  projectType: z.enum(PROJECT_TYPES),
  features: z.array(z.enum(FEATURES)).max(FEATURES.length).refine((f) => new Set(f).size === f.length, "duplicate"),
  platforms: z.array(z.enum(PLATFORMS)).min(1).max(3).refine((f) => new Set(f).size === f.length, "duplicate"),
  integrations: z.number().int().min(0).max(10),
  extraLanguages: z.number().int().min(0).max(5),
  design: z.enum(DESIGN_LEVELS), complexity: z.enum(COMPLEXITIES), maintenance: z.enum(MAINTENANCE),
  currency: CurrencySchema, locale: LocaleSchema,
});
export type EstimateInput = Omit<z.infer<typeof EstimateRequest>, "locale">;

export const HoursRange = z.strictObject({ low: z.number().int().min(0).max(5000), high: z.number().int().min(0).max(5000) }).refine((r) => r.low <= r.high, "low must not exceed high");
export type HoursRange = z.infer<typeof HoursRange>;
const bps = z.number().int().min(0).max(100_000);
export const RateCardConfig = z.strictObject({
  hourlyRateMinor: z.strictObject({ low: minor.min(1), high: minor.min(1) }).refine((r) => r.low <= r.high, "low must not exceed high"),
  contingencyBps: z.strictObject({ low: bps, high: bps }).refine((r) => r.low <= r.high, "low must not exceed high"),
  /** Productive team hours per week, used only for the timeline. */
  weeklyCapacityHours: z.number().int().min(1).max(2000),
  base: z.record(z.enum(PROJECT_TYPES), HoursRange),
  features: z.partialRecord(z.enum(FEATURES), z.strictObject({ hours: HoursRange, projectTypes: z.array(z.enum(PROJECT_TYPES)).min(1), requires: z.array(z.enum(FEATURES)).optional() })),
  platform: HoursRange, integration: HoursRange, language: HoursRange,
  design: z.record(z.enum(DESIGN_LEVELS), HoursRange),
  complexityBps: z.record(z.enum(COMPLEXITIES), z.number().int().min(5_000).max(50_000)),
  maintenanceMonthly: z.record(z.enum(["basic", "active"]), HoursRange),
});
export type RateCardConfig = z.infer<typeof RateCardConfig>;

const Range = z.object({ low: minor, high: minor });
export const FxSnapshot = z.object({ base: CurrencySchema, quote: CurrencySchema, rate: z.string(), effectiveAt: z.string(), sourceLabel: z.string() });
export type FxSnapshot = z.infer<typeof FxSnapshot>;
export const EstimateResult = z.object({
  currency: CurrencySchema,
  lines: z.array(z.object({ key: z.string(), quantity: z.number().int().min(0), hours: z.object({ low: z.number(), high: z.number() }), amount: Range })),
  subtotal: Range, contingency: Range, total: Range,
  recurringMonthly: Range.nullable(),
  hours: z.object({ low: z.number(), high: z.number() }),
  weeks: z.object({ low: z.number().int(), high: z.number().int() }),
  rateCard: z.object({ version: z.string(), baseCurrency: CurrencySchema, ownerApproved: z.boolean(), config: RateCardConfig }),
  fx: FxSnapshot.nullable(),
  assumptions: z.array(z.string()), exclusions: z.array(z.string()), limitations: z.array(z.string()),
});
export type EstimateResult = z.infer<typeof EstimateResult>;
