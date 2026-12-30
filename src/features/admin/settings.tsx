"use client";
import { type GeneralSettings, LOCALES, TOOL_KEYS } from "@contracts";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Alert, Field } from "@/components/ui";
import { LOCALE_NAMES } from "@/i18n/routing";
import { api, type ApiFailure } from "@/lib/client/api";
import { askConfirm } from "@/lib/client/confirm";
import { asFailure, Failure } from "@/lib/client/errors";
import { useLoad } from "@/lib/client/use-load";

type View = GeneralSettings & { pagespeed: { source: "admin" | "env" | null; ending: string | null } };
const NUMBERS = ["scansAnonymous", "scansUser", "retentionLeadDays", "retentionLogDays"] as const;
export function SiteControls() {
  const t = useTranslations("control"), all = useTranslations(), { data, setData, error } = useLoad<View>("/admin/settings");
  const [done, setDone] = useState(""), [failed, setFailed] = useState<{ part: string; error: ApiFailure } | null>(null), [busy, setBusy] = useState(false);
  async function save(part: string, body: object) { setBusy(true); setDone(""); setFailed(null); try { setData(await api<View>("/admin/settings", { method: "PATCH", body })); setDone(part); return true; } catch (e) { setFailed({ part, error: asFailure(e) }); return false; } finally { setBusy(false); } }
  if (!data) return error ? <Failure error={error} /> : <p role="status">{all("common.loading")}</p>;
  const note = (part: string) => <>{done === part && <Alert tone="ok">{t("saved")}</Alert>}{failed?.part === part && <Failure error={failed.error} />}</>, bad = (part: string, k: string) => failed?.part === part && !!failed.error.fieldErrors[k];
  async function key(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const form = e.currentTarget, value = String(new FormData(form).get("key") ?? "").trim(); if (await save("key", { pagespeedKey: value })) form.reset(); }
  const numbers = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); void save("numbers", Object.fromEntries(NUMBERS.map((k) => [k, Number(f.get(k))]))); };
  const words = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); void save("words", { announcement: Object.fromEntries(LOCALES.map((l) => [l, String(f.get(l) ?? "")])) }); };
  return (
    <div className="grid gap-6"><div><h1 className="text-3xl">{t("title")}</h1><p className="text-muted">{t("lead")}</p></div>
      <section className="card grid gap-4"><h2 className="text-xl">{t("tools")}</h2><p className="text-muted">{t("toolsHint")}</p>{note("tools")}
        <ul className="grid gap-2 sm:grid-cols-2">{TOOL_KEYS.map((k) => { const open = !data.closedTools.includes(k); return <li key={k}><label className="choice"><input type="checkbox" role="switch" checked={open} disabled={busy} onChange={() => void save("tools", { closedTools: open ? [...data.closedTools, k] : data.closedTools.filter((x) => x !== k) })} /><span className="flex-1">{all(`tools.${k}.name`)}</span><strong>{t(open ? "open" : "closed")}</strong></label></li>; })}</ul></section>
      <form onSubmit={key} noValidate className="card grid gap-4"><h2 className="text-xl">{t("key")}</h2><p className="text-muted">{t("keyHint")}</p>{note("key")}
        <p>{t("keyNow")}: <strong>{data.pagespeed.source ? `${t(data.pagespeed.source === "admin" ? "fromAdmin" : "fromHost")}, …${data.pagespeed.ending}` : t("noKey")}</strong></p>
        <Field id="key" label={t("newKey")} error={bad("key", "pagespeedKey") ? t("keyRejected") : undefined}>{(a) => <input {...a} name="key" type="password" autoComplete="off" spellCheck={false} dir="ltr" maxLength={120} className="input" />}</Field>
        <div className="flex flex-wrap gap-3"><button className="btn btn-primary" disabled={busy}>{t("checkAndSave")}</button>{data.pagespeed.source === "admin" && <button type="button" className="btn btn-danger" disabled={busy} onClick={async () => { if (await askConfirm(t("forgetConfirm"))) void save("key", { pagespeedKey: null }); }}>{t("forget")}</button>}</div></form>
      <form key={NUMBERS.map((k) => data[k]).join()} onSubmit={numbers} noValidate className="card grid gap-4"><h2 className="text-xl">{t("numbers")}</h2>{note("numbers")}<div className="grid gap-4 md:grid-cols-2">{NUMBERS.map((k) => <Field key={k} id={k} label={t(k)} error={bad("numbers", k) ? all("errors.field") : undefined}>{(a) => <input {...a} name={k} type="number" inputMode="numeric" min={1} className="input" defaultValue={data[k]} />}</Field>)}</div><p className="text-sm text-muted">{t("numbersHint")}</p><button className="btn btn-primary justify-self-start" disabled={busy}>{all("common.save")}</button></form>
      <form onSubmit={words} noValidate className="card grid gap-4"><h2 className="text-xl">{t("words")}</h2><p className="text-muted">{t("wordsHint")}</p>{note("words")}{LOCALES.map((l) => <Field key={l} id={`w-${l}`} label={LOCALE_NAMES[l]}>{(a) => <input {...a} name={l} lang={l} dir={l === "ar" ? "rtl" : "ltr"} maxLength={300} className="input" defaultValue={data.announcement[l]} />}</Field>)}<button className="btn btn-primary justify-self-start" disabled={busy}>{all("common.save")}</button></form>
      <section className="card"><h2 className="text-xl">{t("hosting")}</h2><p className="mt-1 text-muted">{t("hostingText")}</p></section></div>
  );
}
