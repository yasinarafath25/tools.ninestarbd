"use client";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { api, rememberToken } from "@/lib/client/api";
import { useWorker } from "@/lib/client/features";
import { waitForJob } from "./job-progress";

export function PdfButton({ path, token, onPrint }: { path: string; token?: string; onPrint?: () => void }) {
  const worker = useWorker(), t = useTranslations("report"), locale = useLocale(), [state, setState] = useState<"idle" | "busy" | "failed">("idle"), stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  if (!worker) return <button type="button" className="btn btn-primary" onClick={() => { onPrint?.(); setTimeout(() => window.print(), 50); }}>{t("print")}</button>;
  async function go() {
    setState("busy"); const c = (stop.current = new AbortController());
    try {
      const r = await api<{ fileUrl?: string; jobId?: string }>(path, { body: { locale }, token, key: crypto.randomUUID() });
      let url = r.fileUrl;
      if (!url && r.jobId) { if (token) rememberToken(r.jobId, token); url = (await waitForJob(r.jobId, () => undefined, c.signal, 90_000)).fileUrl ?? undefined; }
      if (!url) throw new Error("failed");
      setState("idle"); window.location.assign(url);
    } catch { if (!c.signal.aborted) setState("failed"); }
  }
  return <><button type="button" className="btn btn-primary" disabled={state === "busy"} onClick={go}>{t(state === "busy" ? "pdfBusy" : "pdf")}</button><span role="status" className="text-danger">{state === "failed" ? t("pdfFailed") : ""}</span></>;
}
