import { type Currency, type FxSnapshot, RateCardConfig } from "@contracts";
import { EstimateError } from "@/features/cost-calculator/engine";
import type { Tx } from "@/lib/db";
import { env } from "@/lib/env";
import { ApiError } from "./errors";

/** The published rate card, or null. Outside local development it must also carry the owner's approval. */
export async function publishedCard(tx: Tx) {
  const r = await tx.one<{ version: string; base_currency: Currency; config_json: unknown; owner_approved_at: string | null }>("select version, base_currency, config_json, owner_approved_at from public.rate_cards where status='published'");
  if (!r || (env().APP_ENV !== "local" && !r.owner_approved_at)) return null;
  const c = RateCardConfig.safeParse(r.config_json);
  return c.success ? { version: r.version, baseCurrency: r.base_currency, ownerApproved: r.owner_approved_at !== null, config: c.data } : null;
}
export async function latestFx(tx: Tx, base: Currency, quote: Currency): Promise<FxSnapshot | null> {
  const r = await tx.one<{ decimal_rate: string; effective_at: string; source_label: string }>("select decimal_rate::text, effective_at, source_label from public.fx_rates where base=$1 and quote=$2 and effective_at <= now() order by effective_at desc, created_at desc limit 1", [base, quote]);
  return r && { base, quote, rate: r.decimal_rate.replace(/\.?0+$/, ""), effectiveAt: r.effective_at, sourceLabel: r.source_label };
}
export function asApiError(e: unknown): never {
  if (e instanceof EstimateError) throw e.kind === "INCOMPATIBLE" ? new ApiError("VALIDATION", { [e.field]: `incompatible: ${e.detail}` }) : new ApiError(e.kind);
  throw e;
}
