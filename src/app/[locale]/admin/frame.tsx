"use client";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Frame } from "@/components/frame";
import { usePathname } from "@/i18n/routing";
export function AdminFrame({ children }: { children: ReactNode }) {
  const t = useTranslations(), path = usePathname();
  return <Frame need={/^\/admin(\/jobs)?$/.test(path) ? "staff" : "admin"} label={t("nav.admin")} items={[{ href: "/admin", label: t("admin.leads") }, { href: "/admin/rate-cards", label: t("admin.rates") }, { href: "/admin/business-rules", label: t("admin.rules") }, { href: "/admin/templates", label: t("admin.templates") }, { href: "/admin/settings", label: t("control.title") }, { href: "/admin/jobs", label: t("admin.jobs") }, { href: "/admin/metrics", label: t("admin.metrics") }]}>{children}</Frame>;
}
