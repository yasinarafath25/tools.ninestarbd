import type { Currency } from "@contracts";
export const EXPONENT: Record<Currency, number> = { USD: 2, BDT: 2, IQD: 3 };
/** Formats integer minor units. The currency code is always shown, since "$" and "د" are ambiguous. */
export function formatMoney(minor: number, currency: Currency, locale: string): string {
  const e = EXPONENT[currency];
  return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "code", minimumFractionDigits: minor % 10 ** e === 0 ? 0 : e, maximumFractionDigits: e }).format(minor / 10 ** e);
}
/** Reads a typed amount into minor units. Returns null for anything that is not a plain, non-negative amount. */
export function parseMoney(text: string, currency: Currency): number | null {
  const e = EXPONENT[currency], ascii = text.trim().replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x9e6)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[,\u066c\s]/g, "").replace("\u066b", ".");
  const m = /^(\d{1,12})(?:\.(\d+))?$/.exec(ascii); if (!m || (m[2]?.length ?? 0) > e) return null;
  const n = Number(m[1]! + (m[2] ?? "").padEnd(e, "0")); return Number.isSafeInteger(n) && n <= 1_000_000_000_000 ? n : null;
}
export const toInput = (minor: number, currency: Currency) => { const e = EXPONENT[currency], s = String(minor).padStart(e + 1, "0"), frac = s.slice(-e); return s.slice(0, -e) + (/^0+$/.test(frac) ? "" : `.${frac}`); };
