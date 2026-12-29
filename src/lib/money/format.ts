import type { Currency } from "@contracts";
export const EXPONENT: Record<Currency, number> = { USD: 2, BDT: 2, IQD: 3 };
/** Formats integer minor units. The currency code is always shown, since "$" and "د" are ambiguous. */
export function formatMoney(minor: number, currency: Currency, locale: string): string {
  const e = EXPONENT[currency];
  return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "code", minimumFractionDigits: minor % 10 ** e === 0 ? 0 : e, maximumFractionDigits: e }).format(minor / 10 ** e);
}
