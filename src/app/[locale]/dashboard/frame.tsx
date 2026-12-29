"use client";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Frame } from "@/components/frame";
export function DashboardFrame({ children }: { children: ReactNode }) {
  const t = useTranslations();
  return <Frame need="user" label={t("nav.dashboard")} items={[{ href: "/dashboard", label: t("dash.overview") }, { href: "/dashboard/reports", label: t("dash.reports") }, { href: "/dashboard/estimates", label: t("dash.estimates") }, { href: "/dashboard/proposals", label: t("proposal.title") }, { href: "/dashboard/settings", label: t("dash.settings") }]}>{children}</Frame>;
}
