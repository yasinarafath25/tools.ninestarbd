"use client";
import { useTranslations } from "next-intl";
import { type FormEvent, useEffect, useState } from "react";
import { Alert, Field } from "@/components/ui";
import { api, type ApiFailure } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";
import { useKit } from "@/lib/client/use-kit";
import { ReportView } from "@/lib/report/view";
import { proposalDoc } from "./doc";
import type { SharedView } from "./types";

/** The token sits in the URL fragment, which browsers never send to servers or in referrers. */
export function SharedProposal() {
  const t = useTranslations("proposal"), all = useTranslations(), kit = useKit(), [view, setView] = useState<SharedView | null>(null), [missing, setMissing] = useState(false), [error, setError] = useState<ApiFailure | null>(null), [name, setName] = useState(""), [ok, setOk] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { const load = () => api<SharedView>(`/shared/${encodeURIComponent(location.hash.slice(1) || "-")}`).then((v) => { setView(v); setMissing(false); }, (e) => { if (asFailure(e).code === "NOT_FOUND") setMissing(true); else setError(asFailure(e)); }); void load(); window.addEventListener("hashchange", load); return () => window.removeEventListener("hashchange", load); }, []);
  if (missing) return <><h1 className="sr-only">{t("shareLink")}</h1><Alert>{t("sharedMissing")}</Alert></>;
  if (!view) return error ? <Failure error={error} /> : <p role="status">{all("common.loading")}</p>;
  async function accept(e: FormEvent) { e.preventDefault(); setBusy(true); setError(null); try { const accepted = await api<{ name: string; acceptedAt: string }>(`/shared/${encodeURIComponent(location.hash.slice(1))}/accept`, { body: { name, confirmed: ok } }); setView((v) => v && { ...v, accepted }); } catch (x) { setError(asFailure(x)); } finally { setBusy(false); } }
  return <div className="grid gap-8"><ReportView doc={proposalDoc(kit, view)} />
    {view.accepted ? <Alert tone="ok">{t("acceptedBy", { name: view.accepted.name, date: kit.date(view.accepted.acceptedAt, true) })}</Alert> : view.expired ? <Alert tone="notice">{all("errors.PROPOSAL_EXPIRED")}</Alert> : <form onSubmit={accept} noValidate className="card grid gap-4"><h2 className="text-xl">{t("acceptTitle")}</h2><Failure error={error} /><Field id="acceptName" label={t("yourName")} error={error?.fieldErrors.name && all("errors.required")}>{(a) => <input {...a} className="input" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}</Field><label className="choice"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>{t("acceptText", { n: view.revisionNo })}</span></label><p className="text-sm text-muted">{t("acceptNote")}</p><button className="btn btn-primary justify-self-start" disabled={busy || !ok}>{t("accept")}</button></form>}</div>;
}
