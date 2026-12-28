"use client";
import { useLocale, useTranslations } from "next-intl";
import { LOCALE_NAMES, usePathname, useRouter } from "@/i18n/routing";
import type { Locale } from "@contracts";

export function LocaleSwitch() {
  const locale = useLocale(), t = useTranslations("nav"), path = usePathname(), router = useRouter();
  return (
    <label className="flex items-center gap-2"><span className="sr-only">{t("language")}</span>
      <select className="input w-auto" value={locale} onChange={(e) => router.replace(`${path}${window.location.search}${window.location.hash}`, { locale: e.target.value as Locale, scroll: false })}>
        {Object.entries(LOCALE_NAMES).map(([k, n]) => <option key={k} value={k} lang={k}>{n}</option>)}
      </select></label>
  );
}
