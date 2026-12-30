import { EstimateRequest, EstimateResult } from "@contracts";
import { estimate } from "@/features/cost-calculator/engine";
import { ApiError } from "@/server/errors";
import { route } from "@/server/handler";
import { instantReport } from "@/server/instant";
import { requireTool } from "@/server/scans";
import { asApiError, latestFx, publishedCard } from "@/server/pricing";

export const POST = route({ auth: "optional", idempotent: true, body: EstimateRequest }, async (c) => { await requireTool("calculator"); return instantReport(c, async (tx) => {
  const { locale: _locale, ...input } = c.body, card = await publishedCard(tx);
  if (!card) throw new ApiError("RATES_UNAVAILABLE");
  const fx = input.currency === card.baseCurrency ? null : await latestFx(tx, card.baseCurrency, input.currency);
  let result; try { result = EstimateResult.parse(estimate(input, card, fx)); } catch (e) { asApiError(e); }
  return { kind: "estimate", schemaVersion: 1, engineVersion: `estimate-1.0.0 / ${card.version}`, sourceType: "estimated", status: "succeeded", title: input.projectType, input, result };
}); });
