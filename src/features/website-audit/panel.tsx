"use client";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useEffect, useState } from "react";
import { JobProgress } from "@/components/job-progress";
import { Field } from "@/components/ui";
import { useRouter } from "@/i18n/routing";
import { api, type ApiFailure, rememberToken, tokenFor } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";

export interface Started { jobId: string; accessToken: string | null }
export function WebsitePanel() {
  const t = useTranslations(), locale = useLocale(), router = useRouter();
  const [url, setUrl] = useState(""), [job, setJob] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<ApiFailure | null>(null), [key, setKey] = useState(() => crypto.randomUUID());
  // The main website's form hands the address over in the link. The visitor still starts the check.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the query string exists only in the browser
  useEffect(() => { const given = new URLSearchParams(location.search).get("url"); if (given && given.length <= 2048) setUrl(given); }, []);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try { const r = await api<Started>("/audits", { body: { url, locale }, key }); rememberToken(r.jobId, r.accessToken); setJob(r.jobId); }
    catch (x) { setError(asFailure(x)); } finally { setBusy(false); }
  }
  if (job) return <JobProgress jobId={job} maxMs={180_000} title={t("audit.working", { host: url })} onStop={() => { setJob(null); setKey(crypto.randomUUID()); }} onDone={(id) => { rememberToken(id, tokenFor(job)); router.push(`/reports/${id}`); }} />;
  return (
    <form onSubmit={submit} noValidate className="card grid gap-5">
      <Failure error={error} />
      <Field id="url" label={t("audit.url")} hint={t("audit.urlHint")} error={error?.fieldErrors.url && t(url ? "errors.UNSAFE_URL" : "errors.required")}>{(a) => <input {...a} dir="ltr" type="url" inputMode="url" autoComplete="url" className="input" value={url} onChange={(e) => { setUrl(e.target.value); setKey(crypto.randomUUID()); }} required />}</Field>
      <div className="flex flex-wrap items-center gap-4"><button className="btn btn-primary" disabled={busy}>{t("audit.start")}</button><p className="text-sm text-muted">{t("audit.permission")}</p></div>
    </form>
  );
}
