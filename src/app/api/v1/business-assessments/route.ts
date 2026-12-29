import { BusinessRequest, BusinessResult, BusinessRules } from "@contracts";
import { assess } from "@/features/business-audit/score";
import { ApiError } from "@/server/errors";
import { route } from "@/server/handler";
import { instantReport } from "@/server/instant";
import { findReport } from "@/server/reports";

export const POST = route({ auth: "optional", idempotent: true, body: BusinessRequest }, (c) => instantReport(c, async (tx) => {
  const { previousReportId, ...input } = c.body;
  if (previousReportId && (await findReport(tx, previousReportId, c)).kind !== "business") throw new ApiError("NOT_FOUND");
  const row = await tx.one<{ version: string; config_json: unknown }>("select version, config_json from public.rule_sets where kind='business_rules' and status='published'");
  const rules = row && BusinessRules.safeParse(row.config_json);
  if (!rules?.success) throw new ApiError("RULES_UNAVAILABLE");
  const a = assess(rules.data, input);
  const result = BusinessResult.parse({ ...a, rulesVersion: row!.version, answers: input.answers, limitations: ["self_reported", "equal_weights"], recommendations: a.recommendations.map((r) => ({ ...r, estimate: null })) });
  return { previousReportId, kind: "business", schemaVersion: 1, engineVersion: row!.version, sourceType: "self_reported", status: "succeeded", title: input.industry, input, result };
}));
