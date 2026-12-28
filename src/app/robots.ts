import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  const priv = ["dashboard", "admin", "reports", "shared", "sign-in"].flatMap((p) => ["en", "bn", "ar"].map((l) => `/${l}/${p}`));
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", ...priv] }, sitemap: `${siteUrl()}/sitemap.xml` };
}
