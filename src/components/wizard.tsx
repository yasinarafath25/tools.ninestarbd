"use client";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef } from "react";
import type { ApiFailure } from "@/lib/client/api";
import { Failure } from "@/lib/client/errors";

export function Wizard({ step, total, title, children, error, onBack, onNext, nextLabel, busy }: { step: number; total: number; title: string; children: ReactNode; error?: ApiFailure | null; onBack: () => void; onNext: () => void; nextLabel?: string; busy?: boolean }) {
  const t = useTranslations(), top = useRef<HTMLHeadingElement>(null), shown = useRef(step);
  useEffect(() => { if (shown.current !== step) { shown.current = step; top.current?.focus({ preventScroll: true }); top.current?.scrollIntoView({ block: "center" }); } }, [step]);
  return (
    <div className="card md:p-8">
      <p className="text-sm text-muted">{t("business.step", { n: step + 1, total })}</p>
      <div aria-hidden="true" className="my-3 h-1.5 overflow-hidden rounded-full bg-track"><div className="h-full bg-action transition-[width]" style={{ width: `${((step + 1) / total) * 100}%` }} /></div>
      <h2 ref={top} tabIndex={-1} className="text-2xl outline-none">{title}</h2>
      {children}
      <div className="mt-6"><Failure error={error ?? null} /></div>
      <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-line pt-6">
        {step > 0 ? <button type="button" className="btn btn-secondary" onClick={onBack}>{t("common.back")}</button> : <span />}
        <button type="button" className="btn btn-primary" disabled={busy} onClick={onNext}>{nextLabel ?? t("common.next")}</button>
      </div>
    </div>
  );
}
export function Choices<T extends string>({ legend, name, options, value, onChange, label }: { legend: string; name: string; options: readonly T[]; value: T; onChange: (v: T) => void; label: (v: T) => string }) {
  return <fieldset className="mt-6"><legend className="mb-2 font-semibold">{legend}</legend><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{options.map((o) => <label key={o} className="choice"><input type="radio" name={name} checked={value === o} onChange={() => onChange(o)} /><span>{label(o)}</span></label>)}</div></fieldset>;
}
