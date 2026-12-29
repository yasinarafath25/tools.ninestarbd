"use client";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui";
import { api, ApiFailure, tokenFor } from "@/lib/client/api";

export interface JobView { id: string; status: "queued" | "running" | "succeeded" | "partial" | "failed" | "canceled"; progress: { step?: string; sites?: { url: string; state: string }[] }; errorCode: string | null; reportId: string | null; fileUrl: string | null }
const ENDED = ["succeeded", "partial", "failed", "canceled"];
/** Polls with growing pauses and stops at a hard limit, so nothing waits forever. */
export async function waitForJob(id: string, onUpdate: (j: JobView) => void, signal: AbortSignal, maxMs: number): Promise<JobView> {
  const until = Date.now() + maxMs; let pause = 700, misses = 0;
  for (;;) {
    try { const j = await api<JobView>(`/jobs/${id}`, { token: tokenFor(id), signal }); misses = 0; onUpdate(j); if (ENDED.includes(j.status)) return j; }
    catch (e) { if (signal.aborted || !(e instanceof ApiFailure) || !["NETWORK", "UNAVAILABLE"].includes(e.code) || ++misses > 5) throw e; }
    if (Date.now() > until) throw new ApiFailure("UNAVAILABLE");
    await new Promise((r) => setTimeout(r, pause)); pause = Math.min(4000, pause * 1.25);
  }
}
const KNOWN = ["HOST_NOT_FOUND", "ROBOTS_DISALLOWED", "TIMEOUT", "CONNECTION_REFUSED", "TOO_MANY_REDIRECTS", "UNSAFE_REDIRECT", "BAD_RESPONSE", "ALL_FAILED"] as const;
export function jobErrorKey(code: string | null) {
  if (KNOWN.includes(code as "TIMEOUT")) return code as (typeof KNOWN)[number];
  if (code?.startsWith("BLOCKED")) return "BLOCKED" as const;
  return code?.startsWith("CONNECTION") || code === "DNS_FAILED" ? ("CONNECTION" as const) : ("OTHER" as const);
}
const STEPS = ["connect", "page", "links", "lab"] as const;

export function JobProgress({ jobId, title, maxMs, onDone, onStop }: { jobId: string; title: string; maxMs: number; onDone: (reportId: string) => void; onStop: () => void }) {
  const t = useTranslations(), [job, setJob] = useState<JobView | null>(null), [error, setError] = useState<ApiFailure | null>(null), box = useRef<HTMLDivElement>(null), cb = useRef(onDone);
  useEffect(() => { cb.current = onDone; });
  useEffect(() => { const c = new AbortController(); box.current?.focus();
    waitForJob(jobId, setJob, c.signal, maxMs).then((j) => { if (j.reportId) cb.current(j.reportId); }).catch((e) => { if (!c.signal.aborted) setError(e instanceof ApiFailure ? e : new ApiFailure("INTERNAL")); });
    return () => c.abort();
  }, [jobId, maxMs]);
  const again = <button type="button" className="btn btn-primary mt-4" onClick={onStop}>{t("common.retry")}</button>;
  if (error) return <div><Alert>{t(`errors.${t.has(`errors.${error.code}` as "errors.INTERNAL") ? (error.code as "INTERNAL") : "INTERNAL"}`)}</Alert>{again}</div>;
  if (job?.status === "failed") return <div><Alert>{t(`jobErrors.${jobErrorKey(job.errorCode)}`)}</Alert>{again}</div>;
  if (job?.status === "canceled") return <div><Alert tone="notice">{t("audit.canceled")}</Alert>{again}</div>;
  const at = STEPS.indexOf((job?.progress.step ?? "") as "page");
  return (
    <div ref={box} tabIndex={-1} className="card outline-none">
      <h2 className="text-xl">{title}</h2><p className="mt-1 text-muted">{t("audit.usually")}</p>
      {job?.progress.sites ? <ul className="mt-4 grid gap-2">{job.progress.sites.map((s) => <li key={s.url} className="flex flex-wrap justify-between gap-2 border-b border-line py-2"><bdi className="font-semibold">{s.url}</bdi><span>{t(`jobStatus.${s.state as "queued"}`)}</span></li>)}</ul>
        : <ol className="mt-4 grid gap-1">{STEPS.map((s, i) => <li key={s} aria-current={i === at ? "step" : undefined} className={`flex items-center gap-3 py-1 ${i > at ? "text-muted" : ""}`}>
          <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full border text-sm ${i < at ? "border-action bg-action text-white" : i === at ? "border-2 border-action" : "border-edge"}`}>{i < at ? "✓" : ""}</span><span className={i === at ? "font-semibold" : ""}>{t(`audit.steps.${s}`)}</span></li>)}</ol>}
      <p className="sr-only" role="status">{at >= 0 ? t(`audit.steps.${STEPS[at]!}`) : t("jobStatus.queued")}</p>
      <button type="button" className="btn btn-secondary mt-6" onClick={async () => { const r = await api<{ status: JobView["status"] }>(`/jobs/${jobId}/cancel`, { body: {}, token: tokenFor(jobId) }).catch(() => null); if (r?.status === "canceled") setJob((j) => ({ ...(j ?? { id: jobId, progress: {}, errorCode: null, reportId: null, fileUrl: null }), status: "canceled" })); }}>{t("audit.cancel")}</button>
    </div>
  );
}
