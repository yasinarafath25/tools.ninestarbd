import { z } from "zod";

export const LOCALES = ["en", "bn", "ar"] as const;
export const LocaleSchema = z.enum(LOCALES);
export type Locale = z.infer<typeof LocaleSchema>;

export const CURRENCIES = ["USD", "BDT", "IQD"] as const;
export const CurrencySchema = z.enum(CURRENCIES);
export type Currency = z.infer<typeof CurrencySchema>;

export const SourceTypeSchema = z.enum(["measured", "self_reported", "estimated", "unavailable", "demo"]);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const SeveritySchema = z.enum(["critical", "high", "medium", "low", "info"]);
export type Severity = z.infer<typeof SeveritySchema>;

export const JobStatusSchema = z.enum(["queued", "running", "succeeded", "partial", "failed", "canceled"]);
export type JobStatus = z.infer<typeof JobStatusSchema>;
export const JobKindSchema = z.enum(["website_audit", "competitor_audit", "report_pdf", "revision_pdf"]);
export type JobKind = z.infer<typeof JobKindSchema>;

export const uuid = z.uuid();
export const text = (max: number) => z.string().trim().max(max);
export const requiredText = (max: number) => z.string().trim().min(1).max(max);
/** Money is always an integer count of minor units. 2^53 is far above any total we allow. */
export const minor = z.number().int().min(0).max(1_000_000_000_000);

const Scalar = z.union([z.string().max(2000), z.number(), z.boolean()]);
export const MetricSchema = z.object({
  key: z.string().max(60),
  value: Scalar.nullable(),
  unit: z.enum(["ms", "bytes", "count", "score", "days", "code", "bool", "text", "ratio"]),
  sourceType: z.enum(["measured", "unavailable", "demo"]),
  evidence: z.record(z.string(), z.union([Scalar, z.array(z.string().max(2000)).max(50), z.null()])),
  measuredAt: z.iso.datetime(),
  unavailableReason: z.string().max(60).nullable(),
}).refine((m) => (m.value === null) === (m.unavailableReason !== null), "a metric has either a value or a reason");
export type Metric = z.infer<typeof MetricSchema>;

export const FindingSchema = z.object({
  key: z.string(),
  severity: SeveritySchema,
  metricKey: z.string(),
  params: z.record(z.string(), z.union([z.string(), z.number()])),
  evidence: z.array(z.string().max(2000)).max(25),
  /** Message key of the suggested action, rendered in the reader's language. */
  recommendation: z.string(),
  sourceType: SourceTypeSchema,
});
export type Finding = z.infer<typeof FindingSchema>;

export const CoverageSchema = z.object({ measured: z.number().int().min(0), total: z.number().int().min(0) });
