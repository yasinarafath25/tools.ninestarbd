import { BusinessRequest, BusinessResult, BusinessRules, type Currency } from "@contracts";
import { priceSolutions } from "@/features/business-audit/pricing";
import { assess } from "@/features/business-audit/score";
import { ApiError } from "@/server/errors";
import { route } from "@/server/handler";
import { instantReport } from "@/server/instant";
import { requireTool } from "@/server/scans";
import { latestFx, publishedCard } from "@/server/pricing";
import { findReport } from "@/server/reports";

const CURRENCY_FOR: Partial<Record<string, Currency>> = { bangladesh: "BDT", iraq: "IQD" };
export const POST = route({ auth: "optional", idempotent: true, body: BusinessRequest }, async (c) => { await requireTool("business"); return instantReport(c, async (tx) => {
  const { previousReportId, ...input } = c.body;
  if (previousReportId && (await findReport(tx, previousReportId, c)).kind !== "business") throw new ApiError("NOT_FOUND");
  const row = await tx.one<{ version: string; config_json: unknown }>("select version, config_json from public.rule_sets where kind='business_rules' and status='published'");
  const rules = row && BusinessRules.safeParse(row.config_json);
  if (!rules?.success) throw new ApiError("RULES_UNAVAILABLE");
  const a = assess(rules.data, input);
  const card = await publishedCard(tx), local = CURRENCY_FOR[input.region] ?? "USD";
  const fx = card && local !== card.baseCurrency ? await latestFx(tx, card.baseCurrency, local) : null, currency = fx ? local : card?.baseCurrency ?? local; // no rate: show the base currency
  const result = BusinessResult.parse({ ...a, rulesVersion: row!.version, answers: input.answers, limitations: ["self_reported", "equal_weights"], recommendations: priceSolutions(a.recommendations, rules.data, card, fx, currency) });
  return { previousReportId, kind: "business", schemaVersion: 1, engineVersion: row!.version, sourceType: "self_reported", status: "succeeded", title: input.industry, input, result };
}); });
