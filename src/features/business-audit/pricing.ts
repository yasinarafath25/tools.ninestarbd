import type { BusinessResult, BusinessRules, Currency, EstimateInput, FxSnapshot } from "@contracts";
import { estimate, EstimateError } from "../cost-calculator/engine";
import type { Recommendation } from "./score";

/** Prices each suggestion with the calculator's own engine and rate card, so the two tools can never disagree. */
export function priceSolutions(recs: Recommendation[], rules: BusinessRules, card: Parameters<typeof estimate>[1] | null, fx: FxSnapshot | null, currency: Currency): BusinessResult["recommendations"] {
  return recs.map((r) => {
    const preset = rules.recommendations.find((x) => x.solution === r.solution)!.preset;
    if (!card) return { ...r, estimate: null };
    try {
      const e = estimate({ projectType: preset.projectType as EstimateInput["projectType"], features: preset.features as EstimateInput["features"], platforms: ["web"], integrations: 0, extraLanguages: 0, design: "template", complexity: "standard", maintenance: "none", currency }, card, fx);
      return { ...r, estimate: { lowMinor: e.total.low, highMinor: e.total.high, currency, rateCardVersion: card.version } };
    } catch (e) { if (e instanceof EstimateError) return { ...r, estimate: null }; throw e; }
  });
}
