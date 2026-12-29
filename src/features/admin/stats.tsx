"use client";
import type { JobKind } from "@contracts";
import { useTranslations } from "next-intl";
import { Failure } from "@/lib/client/errors";
import { useKit } from "@/lib/client/use-kit";
import { useLoad } from "@/lib/client/use-load";
import type { ReportKind } from "@/lib/report/types";

export function Grid({ label, head, rows }: { label: string; head: string[]; rows: (string | number)[][] }) {
  return <section className="card"><h2 className="mb-2 text-xl">{label}</h2><div className="table-scroll" tabIndex={0} role="region" aria-label={label}><table className="table"><thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j ? <td key={j}>{c}</td> : <th key={j} scope="row">{c}</th>))}</tr>)}</tbody></table></div></section>;
}
const useKinds = () => { const t = useTranslations(); return (k: JobKind) => ({ website_audit: t("tools.website.name"), competitor_audit: t("tools.competitor.name"), report_pdf: `PDF, ${t("proposal.report")}`, revision_pdf: `PDF, ${t("proposal.title")}` })[k]; };
export function JobHealth() {
  const t = useTranslations(), kit = useKit(), kind = useKinds(), { data: d, error } = useLoad<{ byStatus: { kind: JobKind; status: "queued"; count: number }[]; oldestQueuedSeconds: number; failures: { kind: JobKind; errorCode: string; attempts: number; finishedAt: string }[] }>("/admin/jobs");
  return <div className="grid gap-6"><h1 className="text-3xl">{t("admin.jobs")}</h1><Failure error={error} />{d && <><p>{t("admin.queue")}: <strong>{t("admin.seconds", { n: kit.number(d.oldestQueuedSeconds) })}</strong></p>
    <Grid label={t("common.status")} head={[t("admin.kind"), t("common.status"), t("admin.count")]} rows={d.byStatus.map((r) => [kind(r.kind), t(`jobStatus.${r.status}`), kit.number(r.count)])} /><Grid label={t("admin.failures")} head={[t("admin.kind"), t("admin.reason"), t("common.date")]} rows={d.failures.map((r) => [kind(r.kind), r.errorCode, kit.date(r.finishedAt, true)])} /></>}</div>;
}
export function Usage() {
  const t = useTranslations(), kit = useKit(), kind = useKinds(), n = (x: number) => kit.number(x);
  const { data: d, error } = useLoad<{ reports: { kind: ReportKind; total: number; week: number; partial: number }[]; completion: { kind: JobKind; done: number; ended: number }[]; leads: { status: "NEW"; count: number }[]; proposals: { status: "draft"; count: number }[]; returning: number }>("/admin/metrics"), log = useLoad<{ items: { id: number; action: string; createdAt: string }[] }>("/admin/audit");
  return <div className="grid gap-6"><div><h1 className="text-3xl">{t("admin.metrics")}</h1><p className="text-muted">{t("admin.currentOnly")}</p></div><Failure error={error} />{d && <>
    <Grid label={t("dash.reports")} head={[t("admin.kind"), t("admin.total"), t("admin.week"), t("admin.partial")]} rows={d.reports.map((r) => [t(`report.title.${r.kind}`), n(r.total), n(r.week), n(r.partial)])} /><Grid label={t("admin.completion")} head={[t("admin.kind"), t("admin.count")]} rows={d.completion.map((r) => [kind(r.kind), t("admin.completionOf", { done: n(r.done), ended: n(r.ended) })])} />
    <div className="grid gap-6 md:grid-cols-2"><Grid label={t("admin.leads")} head={[t("admin.stage"), t("admin.count")]} rows={d.leads.map((r) => [t(`admin.stages.${r.status}`), n(r.count)])} /><Grid label={t("proposal.title")} head={[t("common.status"), t("admin.count")]} rows={d.proposals.map((r) => [t(`proposal.status.${r.status}`), n(r.count)])} /></div><p>{t("admin.returning")}: <strong>{n(d.returning)}</strong></p></>}
    {log.data && <Grid label={t("admin.recent")} head={[t("common.actions"), t("common.date")]} rows={log.data.items.map((r) => [r.action, kit.date(r.createdAt, true)])} />}</div>;
}
