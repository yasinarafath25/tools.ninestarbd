"use client";
import { CURRENCIES } from "@contracts";
import { useFormatter, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Field } from "@/components/ui";
import { Link, useRouter } from "@/i18n/routing";
import { api, type ApiFailure } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";
import { useLoad } from "@/lib/client/use-load";
import type { ClientView } from "./types";

export interface Row { id: string; title: string; status: "draft" | "published" | "accepted"; clientName: string; updatedAt: string }
export function ProposalTable({ rows }: { rows: Row[] }) {
  const t = useTranslations(), f = useFormatter();
  return <div className="table-scroll" tabIndex={0} role="region" aria-label={t("proposal.title")}><table className="table"><thead><tr><th scope="col">{t("proposal.name")}</th><th scope="col">{t("proposal.client")}</th><th scope="col">{t("common.status")}</th><th scope="col">{t("common.date")}</th></tr></thead>
    <tbody>{rows.map((p) => <tr key={p.id}><th scope="row"><Link className="link" href={`/dashboard/proposals/${p.id}`}>{p.title}</Link></th><td>{p.clientName}</td><td>{t(`proposal.status.${p.status}`)}</td><td>{f.dateTime(new Date(p.updatedAt), { dateStyle: "medium" })}</td></tr>)}</tbody></table></div>;
}
export function ProposalList() {
  const t = useTranslations("proposal"), all = useTranslations(), router = useRouter();
  const list = useLoad<{ items: Row[] }>("/proposals"), clients = useLoad<{ items: ClientView[] }>("/clients"), templates = useLoad<{ items: { id: string; name: string }[] }>("/proposal-templates");
  const [clientId, setClientId] = useState(""), [error, setError] = useState<ApiFailure | null>(null), [busy, setBusy] = useState(false);
  const known = clients.data?.items ?? [], fresh = !known.length || clientId === "new";
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError(null); const f = new FormData(e.currentTarget), s = (k: string) => String(f.get(k) ?? "");
    try {
      let id = clientId || known[0]?.id || "";
      if (fresh) { id = (await api<ClientView>("/clients", { key: crypto.randomUUID(), body: { name: s("clientName"), company: s("company"), email: s("email") } })).id; await clients.reload(); setClientId(id); }
      const p = await api<{ id: string }>("/proposals", { key: crypto.randomUUID(), body: { clientId: id, title: s("title"), currency: s("currency"), ...(s("templateId") ? { templateId: s("templateId") } : {}) } }); router.push(`/dashboard/proposals/${p.id}`);
    } catch (x) { setError(asFailure(x)); setBusy(false); }
  }
  const err = (k: string) => (error?.fieldErrors[k] ? all("errors.required") : undefined);
  return (
    <div className="grid gap-8"><div><h1 className="text-3xl">{t("title")}</h1><p className="mt-1 text-muted">{t("lead")}</p></div>
      <form onSubmit={create} noValidate className="card grid gap-5"><h2 className="text-xl">{t("new")}</h2><Failure error={error} />
        <div className="grid gap-5 md:grid-cols-2"><Field id="title" label={t("name")} error={err("title")}>{(a) => <input {...a} name="title" className="input" maxLength={200} />}</Field>
          <Field id="currency" label={t("currency")}>{(a) => <select {...a} name="currency" className="input" defaultValue="USD">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>}</Field>
          {known.length > 0 && <Field id="clientId" label={t("client")}>{(a) => <select {...a} className="input" value={clientId || known[0]!.id} onChange={(e) => setClientId(e.target.value)}>{known.map((c) => <option key={c.id} value={c.id}>{[c.name, c.company].filter(Boolean).join(", ")}</option>)}<option value="new">{t("newClient")}</option></select>}</Field>}
          {!!templates.data?.items.length && <Field id="templateId" label={t("template")}>{(a) => <select {...a} name="templateId" className="input"><option value="">{t("blank")}</option>{templates.data!.items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}</Field>}</div>
        {fresh && clients.data && <div className="grid gap-5 md:grid-cols-3"><Field id="clientName" label={t("clientName")} error={err("name")}>{(a) => <input {...a} name="clientName" className="input" maxLength={120} />}</Field><Field id="company" label={t("company")} optional={all("common.optional")}>{(a) => <input {...a} name="company" className="input" maxLength={160} />}</Field><Field id="email" label={t("email")} optional={all("common.optional")} error={error?.fieldErrors.email && all("errors.email")}>{(a) => <input {...a} name="email" type="email" dir="ltr" className="input" maxLength={254} />}</Field></div>}
        <button className="btn btn-primary justify-self-start" disabled={busy || !clients.data}>{all("common.create")}</button></form>
      <Failure error={list.error} />{list.data && (list.data.items.length ? <ProposalTable rows={list.data.items} /> : <p>{t("empty")}</p>)}</div>
  );
}
