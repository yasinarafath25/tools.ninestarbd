"use client";
import type { Locale } from "@contracts";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import type { Me } from "@/components/account-nav";
import { Alert, Field } from "@/components/ui";
import { LOCALE_NAMES, useRouter } from "@/i18n/routing";
import { api, type ApiFailure } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";
import { useLoad } from "@/lib/client/use-load";
export function Settings() {
  const t = useTranslations("dash"), all = useTranslations(), locale = useLocale(), router = useRouter(), { data: me } = useLoad<Me>("/me"), [saved, setSaved] = useState(false), [error, setError] = useState<ApiFailure | null>(null), [gone, setGone] = useState<ApiFailure | null>(null), [sure, setSure] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) { e.preventDefault(); setSaved(false); setError(null); const f = new FormData(e.currentTarget), next = f.get("locale") as Locale; try { await api("/me", { method: "PATCH", body: { displayName: f.get("displayName"), locale: next } }); setSaved(true); if (next !== locale) router.replace("/dashboard/settings", { locale: next }); } catch (x) { setError(asFailure(x)); } }
  async function remove(e: FormEvent<HTMLFormElement>) { e.preventDefault(); setGone(null); try { await api("/me", { method: "DELETE", body: { password: new FormData(e.currentTarget).get("password"), confirm: sure } }); router.push("/"); } catch (x) { setGone(asFailure(x)); } }
  if (!me) return <p role="status">{all("common.loading")}</p>;
  return <div className="grid gap-8"><h1 className="text-3xl">{t("settings")}</h1>
    <form onSubmit={save} className="card grid gap-5"><h2 className="text-xl">{t("profile")}</h2><p dir="ltr" className="text-start text-muted">{me.user?.email}</p><Failure error={error} />{saved && <Alert tone="ok">{all("common.saved")}</Alert>}<div className="grid gap-5 md:grid-cols-2"><Field id="displayName" label={t("displayName")}>{(a) => <input {...a} name="displayName" className="input" autoComplete="name" maxLength={120} defaultValue={me.displayName} />}</Field><Field id="locale" label={t("preferredLanguage")}>{(a) => <select {...a} name="locale" className="input" defaultValue={locale}>{Object.entries(LOCALE_NAMES).map(([k, n]) => <option key={k} value={k} lang={k}>{n}</option>)}</select>}</Field></div><button className="btn btn-primary justify-self-start">{all("common.save")}</button></form>
    <form onSubmit={remove} noValidate className="card grid gap-4 border-danger"><h2 className="text-xl">{t("deleteTitle")}</h2><p>{t("deleteText")}</p><Failure error={gone} /><Field id="password" label={all("auth.password")}>{(a) => <input {...a} name="password" type="password" dir="ltr" autoComplete="current-password" className="input max-w-sm" />}</Field><label className="choice"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span>{t("deleteCheck")}</span></label><button className="btn btn-danger justify-self-start" disabled={!sure}>{t("deleteButton")}</button></form></div>;
}
