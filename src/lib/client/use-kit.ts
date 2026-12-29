"use client";
import type { Locale } from "@contracts";
import { useLocale, useMessages } from "next-intl";
import { useMemo } from "react";
import { makeKit } from "@/lib/report/kit";
export function useKit() { const locale = useLocale() as Locale, m = useMessages(); return useMemo(() => makeKit(locale, m), [locale, m]); }
