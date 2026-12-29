"use client";
import { COMPLEXITIES, type Currency, DESIGN_LEVELS, type EstimateInput, type Feature, FEATURES, MAINTENANCE, PROJECT_TYPES, type ProjectType } from "@contracts";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { Choices, Wizard } from "@/components/wizard";
import { Alert, Field } from "@/components/ui";
import { useRouter } from "@/i18n/routing";
import { api, type ApiFailure, rememberToken } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";
import { PLATFORMS_FOR } from "./engine";

interface Pricing { ownerApproved: boolean; currencies: Currency[]; features: Partial<Record<Feature, { projectTypes: ProjectType[]; requires: Feature[] }>> }
export function CalculatorPanel() {
  const t = useTranslations("estimate"), all = useTranslations(), locale = useLocale(), router = useRouter(), key = useRef("");
  const [pricing, setPricing] = useState<Pricing | null>(null), [loadError, setLoadError] = useState<ApiFailure | null>(null), [error, setError] = useState<ApiFailure | null>(null), [step, setStep] = useState(0), [busy, setBusy] = useState(false), [platformError, setPlatformError] = useState(false);
  const [v, setV] = useState<EstimateInput>({ projectType: "website", features: [], platforms: ["web"], integrations: 0, extraLanguages: 0, design: "custom", complexity: "standard", maintenance: "none", currency: "USD" });
  useEffect(() => { api<Pricing>("/pricing").then((p) => { setPricing(p); const want = locale === "bn" ? "BDT" : locale === "ar" ? "IQD" : "USD"; setV((x) => ({ ...x, currency: p.currencies.includes(want) ? want : p.currencies[0]! })); }).catch((e) => setLoadError(asFailure(e))); }, [locale]);
  const offered = useMemo(() => FEATURES.filter((f) => pricing?.features[f]?.projectTypes.includes(v.projectType)), [pricing, v.projectType]);
  if (loadError) return <Failure error={loadError} />;
  if (!pricing) return <p role="status">{all("common.loading")}</p>;
  const needs = (f: Feature): Feature[] => (pricing.features[f]?.requires ?? []).flatMap((r) => [r, ...needs(r)]);
  const toggle = (f: Feature) => setV((x) => ({ ...x, features: x.features.includes(f) ? x.features.filter((g) => g !== f && !needs(g).includes(f)) : FEATURES.filter((g) => x.features.includes(g) || g === f || needs(f).includes(g)) }));
  const type = (p: ProjectType) => setV((x) => ({ ...x, projectType: p, platforms: p === "mobile" ? ["android"] : ["web"], features: x.features.filter((f) => pricing.features[f]?.projectTypes.includes(p) && needs(f).every((n) => pricing.features[n]?.projectTypes.includes(p))) }));
  async function submit() {
    setBusy(true); setError(null); key.current ||= crypto.randomUUID();
    try { const r = await api<{ id: string; accessToken: string | null }>("/estimates", { key: key.current, body: { ...v, locale } }); rememberToken(r.id, r.accessToken); router.push(`/reports/${r.id}`); }
    catch (e) { setError(asFailure(e)); key.current = ""; setBusy(false); }
  }
  const next = () => { if (step === 2 && (!v.platforms.length || (v.projectType === "mobile" && v.platforms.every((p) => p === "web")))) { setPlatformError(true); return; } setPlatformError(false); if (step < 3) setStep(step + 1); else void submit(); };
  const number = (id: "integrations" | "extraLanguages", max: number) => <Field id={id} label={t(id)} hint={t(`${id}Hint`)}>{(a) => <input {...a} type="number" inputMode="numeric" min={0} max={max} className="input max-w-32" value={v[id]} onChange={(e) => setV({ ...v, [id]: Math.max(0, Math.min(max, Math.trunc(Number(e.target.value)) || 0)) })} />}</Field>;
  const summary: [string, string][] = [[t("typeTitle"), t(`types.${v.projectType}`)], [t("featuresTitle"), v.features.map((f) => t(`features.${f}`)).join(" · ") || all("common.none")], [t("platforms"), v.platforms.map((p) => t(`platform.${p}`)).join(" · ")], [t("integrations"), String(v.integrations)], [t("extraLanguages"), String(v.extraLanguages)], [t("design"), t(`designs.${v.design}`)], [t("complexity"), t(`complexities.${v.complexity}`)], [t("maintenance"), t(`maintenances.${v.maintenance}`)]];
  return (
    <>{!pricing.ownerApproved && <div className="mb-4"><Alert tone="notice">{all("limitations.provisional_rates")}</Alert></div>}
      <Wizard step={step} total={4} title={t((["typeTitle", "featuresTitle", "detailsTitle", "reviewTitle"] as const)[step]!)} error={error} busy={busy} onBack={() => setStep(step - 1)} onNext={next} nextLabel={step === 3 ? t("calculate") : undefined}>
        {step === 0 && <Choices legend={t("typeTitle")} name="type" options={PROJECT_TYPES} value={v.projectType} onChange={type} label={(o) => t(`types.${o}`)} />}
        {step === 1 && <fieldset className="mt-2"><legend className="mb-4 text-muted">{t("featuresHint")}</legend><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{offered.map((f) => <label key={f} className="choice"><input type="checkbox" checked={v.features.includes(f)} onChange={() => toggle(f)} /><span>{t(`features.${f}`)}</span></label>)}</div></fieldset>}
        {step === 2 && <><fieldset className="mt-6" aria-describedby={platformError ? "platform-error" : undefined}><legend className="mb-2 font-semibold">{t("platforms")}</legend><div className="grid gap-2 sm:grid-cols-3">{PLATFORMS_FOR[v.projectType].map((p) => <label key={p} className="choice"><input type="checkbox" checked={v.platforms.includes(p)} disabled={PLATFORMS_FOR[v.projectType].length === 1} onChange={() => setV({ ...v, platforms: v.platforms.includes(p) ? v.platforms.filter((x) => x !== p) : [...v.platforms, p] })} /><span>{t(`platform.${p}`)}</span></label>)}</div>{platformError && <p id="platform-error" role="alert" className="mt-2 font-semibold text-danger">{t("platformsError")}</p>}</fieldset>
          <div className="mt-6 grid gap-6 md:grid-cols-2">{number("integrations", 10)}{number("extraLanguages", 5)}</div>
          <Choices legend={t("design")} name="design" options={DESIGN_LEVELS} value={v.design} onChange={(design) => setV({ ...v, design })} label={(o) => t(`designs.${o}`)} /><Choices legend={t("complexity")} name="complexity" options={COMPLEXITIES} value={v.complexity} onChange={(complexity) => setV({ ...v, complexity })} label={(o) => t(`complexities.${o}`)} /><Choices legend={t("maintenance")} name="maintenance" options={MAINTENANCE} value={v.maintenance} onChange={(maintenance) => setV({ ...v, maintenance })} label={(o) => t(`maintenances.${o}`)} /></>}
        {step === 3 && <><Choices legend={t("currency")} name="currency" options={pricing.currencies} value={v.currency} onChange={(currency) => setV({ ...v, currency })} label={(o) => o} /><dl className="mt-6 divide-y divide-line">{summary.map(([k, x]) => <div key={k} className="grid gap-x-6 py-2 sm:grid-cols-[1fr_2fr]"><dt className="text-muted">{k}</dt><dd className="font-semibold">{x}</dd></div>)}</dl></>}
      </Wizard></>
  );
}
