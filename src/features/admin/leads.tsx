"use client";
import { LEAD_STATUSES } from "@contracts";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import type { Me } from "@/components/account-nav";
import { Field } from "@/components/ui";
import { buildDoc } from "@/features/docs";
import { api, type ApiFailure, download } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";
import { useKit } from "@/lib/client/use-kit";
import { useLoad } from "@/lib/client/use-load";
import type { ReportView as Data } from "@/lib/report/types";
import { ReportView } from "@/lib/report/view";

type Stage = (typeof LEAD_STATUSES)[number];
interface Lead { id: string; name: string; email: string; business: string; message: string; status: Stage; assignedTo: string | null; reportId: string | null; createdAt: string }
interface Person { id: string; name: string }
export function LeadBoard() {
  const t = useTranslations("admin"), all = useTranslations(), [stage, setStage] = useState(""), [offset, setOffset] = useState(0), [failed, setFailed] = useState<ApiFailure | null>(null), me = useLoad<Me>("/me"), admin = me.data?.role === "admin", staff = useLoad<{ items: Person[] }>(admin ? "/admin/staff" : null);
  const { data, error, reload } = useLoad<{ items: Lead[]; more: boolean }>(`/admin/leads?limit=25&offset=${offset}${stage ? `&status=${stage}` : ""}`);
  const people: Person[] = staff.data?.items ?? (me.data?.user && me.data.user.id !== "owner" ? [{ id: me.data.user.id, name: t("me") }] : []);
  return <div className="grid gap-6"><div className="flex flex-wrap items-end justify-between gap-4"><h1 className="text-3xl">{t("leads")}</h1>{admin && <div className="text-end"><button type="button" className="btn btn-secondary" onClick={() => download("/admin/leads/export", "leads.csv").catch((e) => setFailed(asFailure(e)))}>{t("export")}</button><p className="mt-1 text-sm text-muted">{t("exportNote")}</p></div>}</div>
    <Field id="stage" label={t("stage")}>{(a) => <select {...a} className="input max-w-60" value={stage} onChange={(e) => { setStage(e.target.value); setOffset(0); }}><option value="">{t("all")}</option>{LEAD_STATUSES.map((s) => <option key={s} value={s}>{t(`stages.${s}`)}</option>)}</select>}</Field>
    <Failure error={error ?? failed} />{data && !data.items.length && <p>{t("noLeads")}</p>}<ul className="grid gap-4">{data?.items.map((l) => <Row key={l.id} lead={l} people={people} reload={reload} />)}</ul>
    <div className="flex gap-3">{offset > 0 && <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset - 25)}>{all("common.back")}</button>}{data?.more && <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset + 25)}>{all("common.next")}</button>}</div></div>;
}
function Row({ lead: l, people, reload }: { lead: Lead; people: Person[]; reload: () => Promise<void> }) {
  const t = useTranslations("admin"), kit = useKit(), [error, setError] = useState<ApiFailure | null>(null), [open, setOpen] = useState(false), [report, setReport] = useState<Data | null>(null), notes = useLoad<{ items: { id: string; note: string; createdAt: string }[] }>(open ? `/admin/leads/${l.id}/notes` : null);
  const patch = (body: object) => api(`/admin/leads/${l.id}`, { method: "PATCH", body }).then(reload, (e) => setError(asFailure(e)));
  async function add(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const form = e.currentTarget; try { await api(`/admin/leads/${l.id}/notes`, { body: { note: new FormData(form).get("note") } }); form.reset(); await notes.reload(); } catch (x) { setError(asFailure(x)); } }
  return <li className="card grid gap-4"><div className="flex flex-wrap justify-between gap-2"><div><h2 className="text-lg"><bdi>{l.name}</bdi>{l.business && <span className="font-normal text-muted">, <bdi>{l.business}</bdi></span>}</h2><a className="link" dir="ltr" href={`mailto:${l.email}`}>{l.email}</a></div><span className="text-muted">{kit.date(l.createdAt, true)}</span></div>
    {l.message && <p className="whitespace-pre-wrap">{l.message}</p>}<Failure error={error} />
    <div className="flex flex-wrap items-end gap-3"><Field id={`s-${l.id}`} label={t("stage")}>{(a) => <select {...a} className="input" value={l.status} onChange={(e) => patch({ status: e.target.value })}>{LEAD_STATUSES.map((s) => <option key={s} value={s}>{t(`stages.${s}`)}</option>)}</select>}</Field><Field id={`a-${l.id}`} label={t("assigned")}>{(a) => <select {...a} className="input" value={l.assignedTo ?? ""} onChange={(e) => patch({ assignedTo: e.target.value || null })}><option value="">{t("nobody")}</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}{l.assignedTo && !people.some((p) => p.id === l.assignedTo) && <option value={l.assignedTo}>{t("someone")}</option>}</select>}</Field>
      <button type="button" className="btn btn-secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{t("notes")}</button>{l.reportId && <button type="button" className="btn btn-secondary" aria-expanded={!!report} onClick={() => (report ? setReport(null) : api<Data>(`/admin/leads/${l.id}/report`).then(setReport, (e) => setError(asFailure(e))))}>{t("openReport")}</button>}</div>
    {open && <div className="border-t border-line pt-4"><ul className="grid gap-2">{notes.data?.items.map((n) => <li key={n.id}><span className="text-sm text-muted">{kit.date(n.createdAt, true)}</span><p className="whitespace-pre-wrap">{n.note}</p></li>)}</ul><form onSubmit={add} className="mt-3 grid gap-3"><Field id={`n-${l.id}`} label={t("addNote")}>{(a) => <textarea {...a} name="note" rows={2} maxLength={4000} required className="input" />}</Field><button className="btn btn-secondary justify-self-start">{t("addNote")}</button></form></div>}
    {report && <div className="border-t border-line pt-6"><ReportView doc={buildDoc(kit, report)} /></div>}</li>;
}
