"use client";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { JobProgress } from "@/components/job-progress";
import { Field } from "@/components/ui";
import { useRouter } from "@/i18n/routing";
import { api, type ApiFailure, rememberToken, tokenFor } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";
import type { Started } from "../website-audit/panel";

export function CompetitorPanel() {
  const t = useTranslations(), locale = useLocale(), router = useRouter();
  const [urls, setUrls] = useState(["", ""]), [job, setJob] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<ApiFailure | null>(null), [key, setKey] = useState(() => crypto.randomUUID());
  const change = (next: string[]) => { setUrls(next); setKey(crypto.randomUUID()); };
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try { const r = await api<Started>("/competitors", { body: { primaryUrl: urls[0], competitorUrls: urls.slice(1), locale }, key }); rememberToken(r.jobId, r.accessToken); setJob(r.jobId); } catch (x) { setError(asFailure(x)); } finally { setBusy(false); }
  }
  if (job) return <JobProgress jobId={job} maxMs={560_000} title={t("compare.working")} onStop={() => { setJob(null); setKey(crypto.randomUUID()); }} onDone={(id) => { rememberToken(id, tokenFor(job)); router.push(`/reports/${id}`); }} />;
  const problem = (i: number) => { const f = error?.fieldErrors[i === 0 ? "primaryUrl" : `competitorUrls.${i - 1}`]; return f && t(f === "duplicate" ? "compare.duplicate" : urls[i] ? "errors.UNSAFE_URL" : "errors.required"); };
  return (
    <form onSubmit={submit} noValidate className="card grid gap-5"><Failure error={error} />
      {urls.map((u, i) => <div key={i} className="flex items-end gap-2"><div className="flex-1"><Field id={`url-${i}`} label={i === 0 ? t("compare.yours") : t("compare.other", { n: i })} hint={i === 0 ? t("audit.urlHint") : undefined} error={problem(i)}>{(a) => <input {...a} dir="ltr" type="url" inputMode="url" className="input" value={u} onChange={(e) => change(urls.map((x, j) => (j === i ? e.target.value : x)))} />}</Field></div>
        {i > 1 && <button type="button" className="btn btn-quiet" onClick={() => change(urls.filter((_, j) => j !== i))}>{t("common.remove")}<span className="sr-only">: {t("compare.other", { n: i })}</span></button>}</div>)}
      <div className="flex flex-wrap items-center gap-3"><button className="btn btn-primary" disabled={busy}>{t("compare.start")}</button>{urls.length < 4 && <button type="button" className="btn btn-secondary" onClick={() => change([...urls, ""])}>{t("compare.addSite")}</button>}<p className="text-sm text-muted">{t("compare.quota")} {t("audit.permission")}</p></div>
    </form>
  );
}
