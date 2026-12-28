import type { Locale } from "@contracts";
/** Every message carries all three languages side by side, so none can be forgotten. */
export type Tri = readonly [en: string, bn: string, ar: string];
export type Tree = { readonly [k: string]: Tri | Tree };
export type Picked<T> = { -readonly [K in keyof T]: T[K] extends Tri ? string : Picked<T[K]> };
const index: Record<Locale, 0 | 1 | 2> = { en: 0, bn: 1, ar: 2 };
export const isTri = (v: unknown): v is Tri => Array.isArray(v);
export function pick<T extends Tree>(tree: T, locale: Locale): Picked<T> {
  return Object.fromEntries(Object.entries(tree).map(([k, v]) => [k, isTri(v) ? v[index[locale]] : pick(v as Tree, locale)])) as Picked<T>;
}
