"use client";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Alert } from "@/components/ui";
import { ApiFailure } from "./api";

export const asFailure = (e: unknown) => (e instanceof ApiFailure ? e : new ApiFailure("INTERNAL"));
/** Error summary. Takes focus so keyboard and screen reader users land on it. */
export function Failure({ error }: { error: ApiFailure | null }) {
  const t = useTranslations("errors"), f = useFormatter(), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (error) ref.current?.focus(); }, [error]);
  if (!error) return null;
  const code = t.has(error.code as "INTERNAL") ? (error.code as "INTERNAL") : "INTERNAL";
  return <div ref={ref} tabIndex={-1}><Alert>{t(code)}{error.retryAt && <> {t("retryAt", { time: f.dateTime(new Date(error.retryAt), { hour: "numeric", minute: "2-digit", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) })}</>}</Alert></div>;
}
