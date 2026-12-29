import type { Metadata } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { dirOf, routing } from "@/i18n/routing";
import { FeatureProvider } from "@/lib/client/features";
import { env } from "@/lib/env";
import { siteUrl } from "@/lib/seo";
import "../globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { metadataBase: new URL(siteUrl()), title: { default: `${t("brand.product")} · ${t("brand.name")}`, template: `%s · ${t("brand.name")}` }, description: t("meta.description"), icons: { icon: "/brand/icon-192.png" } };
}
export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  await headers(); // The CSP nonce is per request, so pages are rendered per request.
  return <html lang={locale} dir={dirOf(locale)}><body><NextIntlClientProvider><FeatureProvider worker={env().WORKER_ENABLED}><Shell portfolio={process.env.PORTFOLIO_URL || "https://ninestarbd.com"}>{children}</Shell></FeatureProvider></NextIntlClientProvider></body></html>;
}
