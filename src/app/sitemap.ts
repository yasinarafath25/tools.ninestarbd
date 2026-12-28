import { LOCALES } from "@contracts";
import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";
import { TOOLS } from "@/lib/tools";
export const dynamic = "force-dynamic";
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["", "/tools", ...TOOLS.map((t) => `/tools/${t.slug}`), "/contact", "/privacy", "/terms"];
  return paths.flatMap((p) => LOCALES.map((l) => ({ url: `${siteUrl()}/${l}${p}`, alternates: { languages: Object.fromEntries(LOCALES.map((x) => [x, `${siteUrl()}/${x}${p}`])) } })));
}
