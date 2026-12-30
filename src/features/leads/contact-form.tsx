"use client";
import { LEAD_CONSENT_VERSION } from "@contracts";
import { useTranslations } from "next-intl";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Alert, Field } from "@/components/ui";
import { api, type ApiFailure, tokenFor } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";

export function ContactForm() {
  const t = useTranslations("lead"), all = useTranslations(), key = useRef(""), [report, setReport] = useState<string | null>(null), [v, setV] = useState({ name: "", email: "", business: "", message: "" }), [attach, setAttach] = useState(false), [consent, setConsent] = useState(false), [error, setError] = useState<ApiFailure | null>(null), [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the query string exists only in the browser
  useEffect(() => { const id = new URLSearchParams(location.search).get("report"); if (id && /^[0-9a-f-]{36}$/.test(id)) { setReport(id); } }, []);
  if (state === "sent") return <Alert tone="ok">{t("sent")}</Alert>;
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => { setV({ ...v, [k]: e.target.value }); key.current = ""; };
  async function submit(e: FormEvent) {
    e.preventDefault(); setState("busy"); setError(null); key.current ||= crypto.randomUUID();
    try { await api("/leads", { key: key.current, token: report ? tokenFor(report) : undefined, body: { ...v, ...(report && attach ? { reportId: report } : {}), consent, consentVersion: LEAD_CONSENT_VERSION } }); setState("sent"); } catch (x) { setError(asFailure(x)); setState("idle"); key.current = ""; }
  }
  const f = error?.fieldErrors ?? {};
  return (
    <form onSubmit={submit} noValidate className="card grid gap-5"><Failure error={error} />
      <div className="grid gap-5 md:grid-cols-2"><Field id="name" label={t("name")} error={f.name && all("errors.required")}>{(a) => <input {...a} className="input" autoComplete="name" maxLength={120} value={v.name} onChange={set("name")} />}</Field><Field id="email" label={all("common.email")} error={f.email && all("errors.email")}>{(a) => <input {...a} type="email" dir="ltr" className="input" autoComplete="email" maxLength={254} value={v.email} onChange={set("email")} />}</Field></div>
      <Field id="business" label={t("business")} optional={all("common.optional")}>{(a) => <input {...a} className="input" autoComplete="organization" maxLength={160} value={v.business} onChange={set("business")} />}</Field>
      <Field id="message" label={t("message")} optional={all("common.optional")}>{(a) => <textarea {...a} rows={5} className="input" maxLength={4000} value={v.message} onChange={set("message")} />}</Field>
      {report && <label className="choice"><input type="checkbox" checked={attach} onChange={(e) => { setAttach(e.target.checked); key.current = ""; }} /><span>{t("attach")}</span></label>}
      <div><label className="choice"><input type="checkbox" checked={consent} aria-describedby={f.consent ? "consent-error" : undefined} onChange={(e) => setConsent(e.target.checked)} /><span>{t("consent")}</span></label>{f.consent && <p id="consent-error" className="mt-1 text-sm font-semibold text-danger">{t("consentNeeded")}</p>}</div>
      <button className="btn btn-primary justify-self-start" disabled={state === "busy"}>{t("send")}</button></form>
  );
}
