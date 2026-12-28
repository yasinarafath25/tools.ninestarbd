import { z } from "zod";
import { CoverageSchema, FindingSchema, LocaleSchema, MetricSchema } from "./common";

export const UrlInput = z.string().trim().min(1).max(2048);
export const AuditRequest = z.strictObject({ url: UrlInput, locale: LocaleSchema });
export const CompetitorRequest = z.strictObject({
  primaryUrl: UrlInput, competitorUrls: z.array(UrlInput).min(1).max(3), locale: LocaleSchema,
});

export const SiteScanSchema = z.object({
  url: z.string(), finalUrl: z.string().nullable(),
  engineVersion: z.string(), profile: z.string(),
  measuredAt: z.iso.datetime(),
  metrics: z.array(MetricSchema), coverage: CoverageSchema,
});
export type SiteScan = z.infer<typeof SiteScanSchema>;

export const WebsiteResult = SiteScanSchema.extend({
  rulesVersion: z.string(), cached: z.boolean(),
  findings: z.array(FindingSchema), limitations: z.array(z.string()),
});
export type WebsiteResult = z.infer<typeof WebsiteResult>;

export const CompetitorSite = z.object({
  role: z.enum(["primary", "competitor"]), url: z.string(),
  status: z.enum(["succeeded", "partial", "failed"]), errorCode: z.string().nullable(),
  cached: z.boolean(), scan: SiteScanSchema.nullable(),
});
export type CompetitorSite = z.infer<typeof CompetitorSite>;
export const ComparisonRow = z.object({
  metricKey: z.string(), unit: z.string(), direction: z.enum(["higher", "lower"]),
  /** One entry per site, in site order. Null means the value was not measured. */
  values: z.array(z.union([z.number(), z.boolean()]).nullable()),
  /** Sites sharing the best value. Empty unless at least two sites were measured and they differ. */
  best: z.array(z.number().int()),
});
export type ComparisonRow = z.infer<typeof ComparisonRow>;
export const CompetitorResult = z.object({
  rulesVersion: z.string(), sites: z.array(CompetitorSite).min(2).max(4),
  comparison: z.array(ComparisonRow), findings: z.array(FindingSchema),
  coverage: CoverageSchema, limitations: z.array(z.string()),
});
export type CompetitorResult = z.infer<typeof CompetitorResult>;
