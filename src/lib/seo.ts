import { LOCALES } from "@contracts";
import type { Metadata } from "next";
export const siteUrl = () => process.env.APP_URL ?? "http://localhost:3000";
export function pageMeta(locale: string, path: string, title: string, description: string, index = true): Metadata {
  const at = (l: string) => `${siteUrl()}/${l}${path}`;
  return { title, description, alternates: { canonical: at(locale), languages: { ...Object.fromEntries(LOCALES.map((l) => [l, at(l)])), "x-default": at("en") } }, openGraph: { title, description, url: at(locale), type: "website" }, ...(index ? {} : { robots: { index: false, follow: false } }) };
}
