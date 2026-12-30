import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { EmbedBridge } from "@/components/embed-bridge";
import { Shell } from "@/components/shell";
import { dirOf, routing } from "@/i18n/routing";
import { FeatureProvider } from "@/lib/client/features";
import { env } from "@/lib/env";
import { adminPanel, frameParents, mainSite } from "@/lib/main-site";
import { siteUrl } from "@/lib/seo";
import "../globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { metadataBase: new URL(siteUrl()), title: { default: `${t("brand.product")} · ${t("brand.name")}`, template: `%s · ${t("brand.name")}` }, description: t("meta.description"), icons: { icon: "/brand/icon-192.png" } };
}
export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const nonce = (await headers()).get("x-nonce") ?? undefined, main = mainSite(); // The nonce is per request, so pages are rendered per request.
  return <html lang={locale} dir={dirOf(locale)} suppressHydrationWarning><body><script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: "if(self!==top)document.documentElement.dataset.embed=''" }} /><NextIntlClientProvider><FeatureProvider worker={env().WORKER_ENABLED} main={main}><EmbedBridge main={main} parents={frameParents()} panel={adminPanel()} /><Shell portfolio={process.env.PORTFOLIO_URL || "https://ninestarbd.com"}>{children}</Shell></FeatureProvider></NextIntlClientProvider></body></html>;
}
