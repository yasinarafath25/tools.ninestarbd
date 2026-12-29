"use client";
import { type Answer, type Answers, DOMAINS, INDUSTRIES, QUESTION_IDS, REGIONS, SIZES } from "@contracts";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Field } from "@/components/ui";
import { useRouter } from "@/i18n/routing";
import { api, type ApiFailure, rememberToken, tokenFor } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";

const CHOICES: Answer[] = [0, 1, 2, 3, 4, "unknown", "na"];
type Profile = { industry: string; region: string; size: string };
export function BusinessPanel() {
  const t = useTranslations(), b = useTranslations("business"), locale = useLocale(), router = useRouter();
  const [step, setStep] = useState(0), [profile, setProfile] = useState<Profile>({ industry: "", region: "", size: "" }), [answers, setAnswers] = useState<Answers>({});
  const [from, setFrom] = useState<string | null>(null), [error, setError] = useState<ApiFailure | null>(null), [missing, setMissing] = useState(false), [busy, setBusy] = useState(false);
  const top = useRef<HTMLHeadingElement>(null), key = useRef(""), total = DOMAINS.length + 2;
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("from"); if (!id) return;
    api<{ kind: string; input: Partial<Profile> & { answers: Answers } }>(`/reports/${id}`, { token: tokenFor(id) }).then((r) => { if (r.kind !== "business") return; setFrom(id); setAnswers(r.input.answers); setProfile({ industry: r.input.industry ?? "", region: r.input.region ?? "", size: r.input.size ?? "" }); }).catch((e) => setError(asFailure(e)));
  }, []);
  const go = (n: number) => { setStep(n); requestAnimationFrame(() => { top.current?.focus(); top.current?.scrollIntoView({ block: "center" }); }); };
  const next = () => { if (step === 0 && (!profile.industry || !profile.region)) { setMissing(true); document.getElementById(profile.industry ? "region" : "industry")?.focus(); return; } setMissing(false); go(step + 1); };
  async function submit() {
    setBusy(true); setError(null); key.current ||= crypto.randomUUID();
    try {
      const r = await api<{ id: string; accessToken: string | null }>("/business-assessments", { key: key.current, token: from ? tokenFor(from) : undefined, body: { industry: profile.industry, region: profile.region, ...(profile.size ? { size: profile.size } : {}), answers, locale, ...(from ? { previousReportId: from } : {}) } });
      rememberToken(r.id, r.accessToken); router.push(`/reports/${r.id}`);
    } catch (e) { setError(asFailure(e)); key.current = ""; setBusy(false); }
  }
  const select = (id: keyof Profile, options: readonly string[], group: "industries" | "regions" | "sizes", required: boolean) => (
    <Field id={id} label={b(id as "industry")} optional={required ? undefined : t("common.optional")} error={required && missing && !profile[id] ? t("errors.required") : undefined}>{(a) => (
      <select {...a} className="input" required={required} value={profile[id]} onChange={(e) => setProfile({ ...profile, [id]: e.target.value })}><option value="">{b("choose")}</option>{options.map((o) => <option key={o} value={o}>{b(`${group}.${o}` as "industries.retail")}</option>)}</select>)}</Field>);
  const domain = DOMAINS[step - 1], count = QUESTION_IDS.filter((q) => typeof answers[q] === "number" || answers[q] === "na").length;
  return (
    <div className="card md:p-8">
      <p className="text-sm text-bark">{b("step", { n: step + 1, total })}</p>
      <div aria-hidden="true" className="my-3 h-1.5 overflow-hidden rounded-full bg-sand"><div className="h-full bg-teal transition-[width]" style={{ width: `${((step + 1) / total) * 100}%` }} /></div>
      <h2 ref={top} tabIndex={-1} className="text-2xl outline-none">{step === 0 ? b("about") : domain ? b(`domains.${domain}`) : b("review")}</h2>
      {step === 0 && <div className="mt-5 grid gap-5 md:grid-cols-3">{select("industry", INDUSTRIES, "industries", true)}{select("region", REGIONS, "regions", true)}{select("size", SIZES, "sizes", false)}</div>}
      {domain && <><p className="mt-1 text-bark">{b("howOften")}</p>{([1, 2, 3] as const).map((n) => { const q = `${domain}_${n}` as const; return (
        <fieldset key={q} className="mt-6"><legend className="mb-2 font-semibold">{b(`q.${q}`)}</legend><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{CHOICES.map((c) => (
          <label key={c} className="choice"><input type="radio" name={q} checked={answers[q] === c} onChange={() => setAnswers({ ...answers, [q]: c })} /><span>{b(`levels.${c}`)}</span></label>))}</div></fieldset>); })}</>}
      {step === total - 1 && <div className="mt-4"><p>{b("answered", { n: count, total: QUESTION_IDS.length })}</p>
        <div className="mt-4 divide-y divide-line">{DOMAINS.map((d, i) => <section key={d} className="py-4"><div className="flex items-center justify-between gap-3"><h3 className="text-lg">{b(`domains.${d}`)}</h3><button type="button" className="btn btn-quiet" onClick={() => go(i + 1)}>{t("common.edit")}<span className="sr-only">: {b(`domains.${d}`)}</span></button></div>
          <dl className="grid gap-1">{([1, 2, 3] as const).map((n) => { const a = answers[`${d}_${n}`]; return <div key={n} className="grid gap-x-4 sm:grid-cols-[2fr_1fr]"><dt>{b(`q.${d}_${n}`)}</dt><dd className={a === undefined ? "text-bark" : "font-semibold"}>{a === undefined ? b("skipped") : b(`levels.${a}`)}</dd></div>; })}</dl></section>)}</div></div>}
      <div className="mt-6"><Failure error={error} /></div>
      <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-line pt-6">
        {step > 0 ? <button type="button" className="btn btn-secondary" onClick={() => go(step - 1)}>{t("common.back")}</button> : <span />}
        {step < total - 1 ? <button type="button" className="btn btn-primary" onClick={next}>{t("common.next")}</button> : <button type="button" className="btn btn-primary" disabled={busy} onClick={submit}>{b("show")}</button>}
      </div>
    </div>
  );
}
