import { z } from "zod";
import { CurrencySchema, LocaleSchema, minor } from "./common";

export const INDUSTRIES = ["retail", "ecommerce", "food", "health", "education", "manufacturing", "services", "travel", "construction", "nonprofit", "other"] as const;
export const REGIONS = ["bangladesh", "iraq", "gulf", "south_asia", "europe", "north_america", "other"] as const;
export const SIZES = ["solo", "2-10", "11-50", "51-200", "200+"] as const;
export const DOMAINS = ["website", "acquisition", "sales", "inventory", "accounting", "support", "security", "automation"] as const;
export type Domain = (typeof DOMAINS)[number];
export const SOLUTIONS = ["website", "crm", "pos", "booking", "inventory", "automation", "security"] as const;
export const QUESTION_IDS = DOMAINS.flatMap((d) => [1, 2, 3].map((n) => `${d}_${n}` as const));
export const AnswerSchema = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal("unknown"), z.literal("na")]);
export type Answer = z.infer<typeof AnswerSchema>;
export const AnswersSchema = z.partialRecord(z.enum(QUESTION_IDS), AnswerSchema);
export type Answers = z.infer<typeof AnswersSchema>;

export const BusinessRequest = z.strictObject({
  industry: z.enum(INDUSTRIES), region: z.enum(REGIONS), size: z.enum(SIZES).optional(),
  answers: AnswersSchema, locale: LocaleSchema,
  /** Set when the answers of an existing report were edited; a new report version is created. */
  previousReportId: z.uuid().optional(),
});

/** Published rule set. Weights are integers so scores are exact. */
export const BusinessRules = z.strictObject({
  questions: z.array(z.strictObject({ id: z.enum(QUESTION_IDS), domain: z.enum(DOMAINS), weight: z.number().int().min(1).max(100) })).min(1),
  recommendations: z.array(z.strictObject({
    solution: z.enum(SOLUTIONS),
    triggers: z.array(z.strictObject({ question: z.enum(QUESTION_IDS), maxLevel: z.number().int().min(0).max(3) })).min(1).max(8),
    minMatches: z.number().int().min(1), priority: z.enum(["high", "medium", "low"]),
    industries: z.array(z.enum(INDUSTRIES)).optional(),
    /** Calculator inputs that price this solution from the published rate card. */
    preset: z.strictObject({ projectType: z.string(), features: z.array(z.string()) }),
  })),
});
export type BusinessRules = z.infer<typeof BusinessRules>;

export const DomainScore = z.object({ domain: z.enum(DOMAINS), score: z.number().nullable(), coverage: z.number().nullable() });
export const BusinessResult = z.object({
  rulesVersion: z.string(),
  score: z.number().int().min(0).max(100).nullable(),
  scoreUnavailableReason: z.enum(["low_coverage", "nothing_applicable"]).nullable(),
  coveragePercent: z.number().int().min(0).max(100).nullable(),
  domains: z.array(DomainScore),
  recommendations: z.array(z.object({
    solution: z.enum(SOLUTIONS), priority: z.enum(["high", "medium", "low"]),
    because: z.array(z.object({ question: z.enum(QUESTION_IDS), answer: z.number().int().min(0).max(4) })),
    estimate: z.object({ lowMinor: minor, highMinor: minor, currency: CurrencySchema, rateCardVersion: z.string() }).nullable(),
  })),
  answers: AnswersSchema, limitations: z.array(z.string()),
});
export type BusinessResult = z.infer<typeof BusinessResult>;
