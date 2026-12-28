import { LOCALES } from "@contracts";
import { createNavigation } from "next-intl/navigation";
import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({ locales: LOCALES, defaultLocale: "en", localePrefix: "always", localeCookie: { name: "NST_LOCALE", maxAge: 31_536_000, sameSite: "lax" } });
export const { Link, usePathname, useRouter, redirect, getPathname } = createNavigation(routing);
export const LOCALE_NAMES = { en: "English", bn: "বাংলা", ar: "العربية" } as const;
export const dirOf = (l: string) => (l === "ar" ? "rtl" : "ltr");
