"use client";
import { type ConfigKind, CURRENCIES, type Currency, type HoursRange, type RateCardConfig } from "@contracts";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Alert, Field } from "@/components/ui";
import { askConfirm } from "@/lib/client/confirm";
import { api, ApiFailure } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";
import { useKit } from "@/lib/client/use-kit";
import { useLoad } from "@/lib/client/use-load";
import { parseMoney, toInput } from "@/lib/money/format";
import { lineLabel } from "../cost-calculator/doc";
import { Grid } from "./stats";

interface Item { id: string; version: string; status: "draft" | "published" | "archived"; config: unknown; updatedAt: string; baseCurrency?: Currency; ownerApprovedAt?: string | null }
const TITLE = { "rate-cards": "rates", "business-rules": "rules", templates: "templates" } as const;
export function ConfigManager({ kind }: { kind: ConfigKind }) {
  const t = useTranslations("admin"), { data, error, reload } = useLoad<{ items: Item[] }>(`/admin/config/${kind}`);
  return <div className="grid gap-6"><h1 className="text-3xl">{t(TITLE[kind])}</h1><Failure error={error} />{data && !data.items.length && <p>{t("noConfig")}</p>}{data?.items.map((i) => <Version key={`${i.id}${i.updatedAt}`} kind={kind} item={i} reload={reload} />)}{kind === "rate-cards" && <Rates />}</div>;
}
function Version({ kind, item, reload }: { kind: ConfigKind; item: Item; reload: () => Promise<void> }) {
  const t = useTranslations("admin"), all = useTranslations(), draft = item.status === "draft", rate = kind === "rate-cards", [open, setOpen] = useState(draft), [text, setText] = useState(() => JSON.stringify(item.config, null, 2)), [error, setError] = useState<ApiFailure | null>(null), [json, setJson] = useState(false), [approved, setApproved] = useState(false);
  const base = `/admin/config/${kind}`, run = (p: Promise<unknown>) => { setError(null); return p.then(reload, (e) => setError(asFailure(e))); };
  const parse = () => { try { setJson(false); return JSON.parse(text) as unknown; } catch { setJson(true); return null; } }, fields = Object.keys(error?.fieldErrors ?? {});
  const save = (config: unknown) => config && run(api(`${base}/${item.id}`, { method: "PATCH", body: { config, expectedUpdatedAt: item.updatedAt } }));
  return <section className="card grid gap-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg"><bdi>{item.version}</bdi> <span className="text-base font-normal text-muted">{t(`state.${item.status}`)}{rate && `, ${t(item.ownerApprovedAt ? "approved" : "notApproved")}`}</span></h2><button type="button" className="btn btn-quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{t("config")}<span className="sr-only">: {item.version}</span></button></div>
    <Failure error={error} />{fields.length > 0 && <p className="text-danger" dir="ltr">{t("problems", { fields: fields.slice(0, 5).join(", ") })}</p>}
    {open && (rate ? <RateForm item={item} disabled={!draft} onSave={save} /> : <><Field id={`c-${item.id}`} label={t("config")} hint={t("configHint")} error={json ? t("badJson") : undefined}>{(a) => <textarea {...a} dir="ltr" spellCheck={false} rows={16} readOnly={!draft} className="input font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} />}</Field>{draft && <button type="button" className="btn btn-secondary justify-self-start" onClick={() => save(parse())}>{all("common.save")}</button>}</>)}
    {draft && <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">{rate && <label className="choice"><input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} /><span>{t("approve")}</span></label>}<button type="button" className="btn btn-primary" onClick={async () => { if (await askConfirm(t("publishConfirm"))) void run(api(`${base}/${item.id}/publish`, { body: { expectedUpdatedAt: item.updatedAt, ownerApproved: approved } })); }}>{t("publish")}</button><button type="button" className="btn btn-danger" onClick={() => run(api(`${base}/${item.id}`, { method: "DELETE", body: {} }))}>{all("common.delete")}</button></div>}
    {!draft && <Copy taken={!!error?.fieldErrors.version} onCopy={(version) => run(api(base, { body: { version, config: item.config, ...(item.baseCurrency ? { baseCurrency: item.baseCurrency } : {}) } }))}>{item.status === "published" && <button type="button" className="btn btn-danger" onClick={() => run(api(`${base}/${item.id}/archive`, { body: {} }))}>{t("archive")}</button>}</Copy>}</section>;
}
function Copy({ onCopy, taken, children }: { onCopy: (v: string) => void; taken: boolean; children: React.ReactNode }) {
  const t = useTranslations("admin"), [v, setV] = useState(""), id = `v-${useState(() => crypto.randomUUID())[0]}`;
  return <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4"><Field id={id} label={t("version")} error={taken ? t("versionTaken") : undefined}>{(a) => <input {...a} dir="ltr" className="input" value={v} onChange={(e) => setV(e.target.value)} />}</Field><button type="button" className="btn btn-secondary" disabled={!v.trim()} onClick={() => onCopy(v.trim())}>{t("newDraft")}</button>{children}</div>;
}
/** Every hours range in the card as an editable row, so prices can be set without touching JSON. */
function RateForm({ item, disabled, onSave }: { item: Item; disabled: boolean; onSave: (c: unknown) => void }) {
  const t = useTranslations("admin"), all = useTranslations(), kit = useKit(), c = item.config as RateCardConfig, cur = item.baseCurrency ?? "USD", [bad, setBad] = useState(false);
  const rows: [path: string[], name: string, range: HoursRange][] = [...Object.entries(c.base).map(([k, v]): [string[], string, HoursRange] => [["base", k], lineLabel(kit, `type.${k}`), v]), ...Object.entries(c.features).map(([k, v]): [string[], string, HoursRange] => [["features", k, "hours"], lineLabel(kit, `feature.${k}`), v!.hours]), ...Object.entries(c.design).map(([k, v]): [string[], string, HoursRange] => [["design", k], lineLabel(kit, `design.${k}`), v]), ...(["platform", "integration", "language"] as const).map((k): [string[], string, HoursRange] => [[k], lineLabel(kit, k), c[k]]), ...Object.entries(c.maintenanceMonthly).map(([k, v]): [string[], string, HoursRange] => [["maintenanceMonthly", k], `${all("estimate.maintenance")}: ${all(`estimate.maintenances.${k as "basic"}`)}`, v])];
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget), s = (k: string) => String(f.get(k) ?? ""), next = structuredClone(c) as unknown as Record<string, unknown>; let ok = true;
    const int = (k: string) => { const v = /^\d{1,5}$/.test(s(k)) ? Number(s(k)) : NaN; if (Number.isNaN(v)) ok = false; return v; }, money = (k: string) => { const v = parseMoney(s(k), cur); if (!v) ok = false; return v ?? 0; }, pct = (k: string) => { const v = Number(s(k)); if (!s(k) || !(v >= 0 && v <= 100)) ok = false; return Math.round(v * 100); };
    next.hourlyRateMinor = { low: money("rate-low"), high: money("rate-high") }; next.contingencyBps = { low: pct("cont-low"), high: pct("cont-high") }; next.weeklyCapacityHours = int("capacity");
    for (const [path] of rows) { let o = next; for (const p of path.slice(0, -1)) o = o[p] as Record<string, unknown>; o[path.at(-1)!] = { low: int(`${path.join(".")}-low`), high: int(`${path.join(".")}-high`) }; }
    setBad(!ok); if (ok) onSave(next);
  }
  const pair = (k: string, name: string, lo: string, hi: string) => (["low", "high"] as const).map((s) => <input key={s} name={`${k}-${s}`} aria-label={t(s === "low" ? "lowOf" : "highOf", { name })} defaultValue={s === "low" ? lo : hi} readOnly={disabled} inputMode="decimal" dir="ltr" className="input" />);
  return <form onSubmit={submit} noValidate className="grid gap-4"><div className="grid gap-x-3 gap-y-2 sm:grid-cols-[2fr_1fr_1fr] sm:items-center"><span className="font-semibold">{t("hourlyRate", { currency: cur })}</span>{pair("rate", t("hourlyRate", { currency: cur }), toInput(c.hourlyRateMinor.low, cur), toInput(c.hourlyRateMinor.high, cur))}<span className="font-semibold">{t("contingency")}</span>{pair("cont", t("contingency"), String(c.contingencyBps.low / 100), String(c.contingencyBps.high / 100))}<span className="font-semibold">{t("capacity")}</span><input name="capacity" aria-label={t("capacity")} defaultValue={c.weeklyCapacityHours} readOnly={disabled} inputMode="numeric" dir="ltr" className="input" /></div>
    <h3 className="text-base">{t("hours")}</h3><div className="grid gap-x-3 gap-y-2 sm:grid-cols-[2fr_1fr_1fr] sm:items-center">{rows.map(([p, name, r]) => <div key={p.join(".")} className="contents"><span>{name}</span>{pair(p.join("."), name, String(r.low), String(r.high))}</div>)}</div>{bad && <Alert>{all("errors.VALIDATION")}</Alert>}{!disabled && <button className="btn btn-secondary justify-self-start">{all("common.save")}</button>}</form>;
}
function Rates() {
  const t = useTranslations("admin"), all = useTranslations(), kit = useKit(), { data, reload } = useLoad<{ items: { base: string; quote: string; rate: string; effectiveAt: string; sourceLabel: string }[] }>("/admin/fx"), [error, setError] = useState<ApiFailure | null>(null);
  async function add(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const form = e.currentTarget, f = new FormData(form), day = String(f.get("day")); setError(null); try { await api("/admin/fx", { body: { base: f.get("base"), quote: f.get("quote"), rate: f.get("rate"), sourceLabel: f.get("source"), effectiveAt: day ? new Date(`${day}T00:00:00Z`).toISOString() : new Date().toISOString() } }); form.reset(); await reload(); } catch (x) { setError(asFailure(x)); } }
  const cur = (id: string, label: string, d: string) => <Field id={id} label={label}>{(a) => <select {...a} name={id} defaultValue={d} className="input">{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>}</Field>;
  return <><section className="card grid gap-4"><div><h2 className="text-xl">{t("fx")}</h2><p className="text-muted">{t("fxHint")}</p></div><Failure error={error} /><form onSubmit={add} noValidate className="grid gap-4 md:grid-cols-3">{cur("base", t("from"), "USD")}{cur("quote", t("to"), "BDT")}<Field id="rate" label={t("rate")} error={error?.fieldErrors.rate && all("errors.field")}>{(a) => <input {...a} name="rate" inputMode="decimal" dir="ltr" className="input" />}</Field><Field id="day" label={t("effective")}>{(a) => <input {...a} name="day" type="date" className="input" />}</Field><Field id="source" label={t("source")} error={error?.fieldErrors.sourceLabel && all("errors.required")}>{(a) => <input {...a} name="source" maxLength={200} className="input" />}</Field><button className="btn btn-secondary self-end">{all("common.add")}</button></form></section>
    {data && <Grid label={t("fx")} head={[t("from"), t("rate"), t("effective"), t("source")]} rows={data.items.map((r) => [`${r.base} → ${r.quote}`, r.rate, kit.date(r.effectiveAt), r.sourceLabel])} />}</>;
}
