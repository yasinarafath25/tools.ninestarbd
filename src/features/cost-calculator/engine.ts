import type { Currency, EstimateInput, EstimateResult, Feature, FxSnapshot, HoursRange, ProjectType, RateCardConfig } from "@contracts";
import { EXPONENT } from "@/lib/money/format";

export class EstimateError extends Error { constructor(readonly kind: "INCOMPATIBLE" | "RATES_UNAVAILABLE" | "FX_UNAVAILABLE", readonly field = "_", readonly detail = "") { super(`${kind} ${field} ${detail}`); } }
/** Integer division that rounds halves up. All money arithmetic goes through it. */
export const divRound = (a: bigint, b: bigint) => (a * 2n + b) / (b * 2n);
const RATE_SCALE = 100_000_000n;
export function parseRate(rate: string): bigint {
  const m = /^(\d{1,12})(?:\.(\d{1,8}))?$/.exec(rate); const v = m ? BigInt(m[1]!) * RATE_SCALE + BigInt((m[2] ?? "").padEnd(8, "0")) : 0n;
  if (v <= 0n) throw new EstimateError("FX_UNAVAILABLE", "currency", rate);
  return v;
}
/** Converts minor units exactly, taking each currency's exponent into account, then rounds once. */
export const convert = (minor: number, from: Currency, to: Currency, rate: string): number => Number(divRound(BigInt(minor) * parseRate(rate) * 10n ** BigInt(EXPONENT[to]), RATE_SCALE * 10n ** BigInt(EXPONENT[from])));

export const PLATFORMS_FOR: Record<ProjectType, readonly ("web" | "android" | "ios")[]> = { website: ["web"], ecommerce: ["web"], mobile: ["android", "ios", "web"], custom: ["web", "android", "ios"] };
export const DEPENDENCIES_CAVEAT = "timeline_depends";
interface Card { version: string; baseCurrency: Currency; ownerApproved: boolean; config: RateCardConfig }

function check(input: EstimateInput, c: RateCardConfig) {
  for (const p of input.platforms) if (!PLATFORMS_FOR[input.projectType].includes(p)) throw new EstimateError("INCOMPATIBLE", "platforms", p);
  if (input.projectType === "mobile" && !input.platforms.some((p) => p !== "web")) throw new EstimateError("INCOMPATIBLE", "platforms", "web");
  for (const f of input.features) {
    const d = c.features[f];
    if (!d) throw new EstimateError("RATES_UNAVAILABLE", "features", f);
    if (!d.projectTypes.includes(input.projectType)) throw new EstimateError("INCOMPATIBLE", "features", f);
    const need = d.requires?.find((r) => !input.features.includes(r)); if (need) throw new EstimateError("INCOMPATIBLE", "features", `${f} requires ${need}`);
  }
}
export function estimate(input: EstimateInput, card: Card, fx: FxSnapshot | null): EstimateResult {
  const c = card.config; check(input, c);
  if (input.currency !== card.baseCurrency && (!fx || fx.base !== card.baseCurrency || fx.quote !== input.currency)) throw new EstimateError("FX_UNAVAILABLE", "currency");
  const local = (minor: number) => (input.currency === card.baseCurrency ? minor : convert(minor, card.baseCurrency, input.currency, fx!.rate));
  const factor = c.complexityBps[input.complexity];
  const minutes = (h: number, qty: number, bps: number) => Math.ceil((h * qty * 60 * bps) / 10_000);
  const pay = (min: number, rate: number) => local(Number(divRound(BigInt(min) * BigInt(rate), 60n)));
  const priced = (h: HoursRange, qty: number, bps: number) => { const low = minutes(h.low, qty, bps), high = minutes(h.high, qty, bps); return { min: { low, high }, amount: { low: pay(low, c.hourlyRateMinor.low), high: pay(high, c.hourlyRateMinor.high) } }; };
  const parts: [string, number, HoursRange][] = [
    [`type.${input.projectType}`, 1, c.base[input.projectType]], ...input.features.map((f): [string, number, HoursRange] => [`feature.${f}`, 1, c.features[f as Feature]!.hours]), [`design.${input.design}`, 1, c.design[input.design]],
    ["platform", input.platforms.length - 1, c.platform], ["integration", input.integrations, c.integration], ["language", input.extraLanguages, c.language],
  ];
  const lines = parts.filter(([, q]) => q > 0).map(([key, quantity, h]) => ({ key, quantity, ...priced(h, quantity, factor) }));
  const sum = (pickOf: (l: (typeof lines)[number]) => number) => lines.reduce((s, l) => s + pickOf(l), 0);
  const subtotal = { low: sum((l) => l.amount.low), high: sum((l) => l.amount.high) }, total = { low: sum((l) => l.min.low), high: sum((l) => l.min.high) };
  const share = (n: number, bps: number) => Number(divRound(BigInt(n) * BigInt(bps), 10_000n));
  const contingency = { low: share(subtotal.low, c.contingencyBps.low), high: share(subtotal.high, c.contingencyBps.high) };
  const hours = (m: number) => Math.round((m / 60) * 10) / 10, weeks = (m: number) => Math.ceil(m / (c.weeklyCapacityHours * 60));
  return {
    currency: input.currency, lines: lines.map((l) => ({ key: l.key, quantity: l.quantity, hours: { low: hours(l.min.low), high: hours(l.min.high) }, amount: l.amount })),
    subtotal, contingency, total: { low: subtotal.low + contingency.low, high: subtotal.high + contingency.high },
    recurringMonthly: input.maintenance === "none" ? null : priced(c.maintenanceMonthly[input.maintenance], 1, 10_000).amount,
    hours: { low: hours(total.low), high: hours(total.high) }, weeks: { low: weeks(total.low), high: weeks(total.high) },
    rateCard: { version: card.version, baseCurrency: card.baseCurrency, ownerApproved: card.ownerApproved, config: c }, fx: input.currency === card.baseCurrency ? null : fx,
    assumptions: ["scope_as_chosen", "content_supplied", "one_team", DEPENDENCIES_CAVEAT], exclusions: ["hosting_domain", "third_party_fees", "content_writing", "taxes"],
    limitations: ["not_quote", ...(card.ownerApproved ? [] : ["provisional_rates"]), ...(input.currency === card.baseCurrency ? [] : ["fixed_fx"])],
  };
}
