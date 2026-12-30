"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/routing";
import { askConfirm } from "@/lib/client/confirm";
import { api, type ApiFailure } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";
import { useKit } from "@/lib/client/use-kit";
import { useLoad } from "@/lib/client/use-load";
import type { ReportKind } from "@/lib/report/types";

export interface Item { id: string; kind: ReportKind; title: string; status: "succeeded" | "partial"; createdAt: string; expiresAt: string }
export function useReportName() { const t = useTranslations(); return (r: Pick<Item, "kind" | "title">) => (r.kind === "estimate" ? t(`estimate.types.${r.title as "website"}`) : r.kind === "business" ? t(`business.industries.${r.title as "retail"}`) : r.title); }
export function ReportTable({ rows, onDelete }: { rows: Item[]; onDelete?: (r: Item) => void }) {
  const t = useTranslations(), kit = useKit(), name = useReportName();
  return <div className="table-scroll" tabIndex={0} role="region" aria-label={t("dash.reports")}><table className="table"><thead><tr><th scope="col">{t("proposal.report")}</th><th scope="col">{t("admin.kind")}</th><th scope="col">{t("common.status")}</th><th scope="col">{t("common.date")}</th>{onDelete && <th scope="col">{t("common.actions")}</th>}</tr></thead><tbody>{rows.map((r) => <tr key={r.id}><th scope="row"><Link className="link" href={`/reports/${r.id}`}><bdi>{name(r)}</bdi></Link></th><td>{t(`report.title.${r.kind}`)}</td><td>{t(`jobStatus.${r.status}`)}</td><td>{kit.date(r.createdAt)}</td>{onDelete && <td><button type="button" className="btn btn-quiet" onClick={() => onDelete(r)}>{t("common.delete")}<span className="sr-only">: {name(r)}, {kit.date(r.createdAt)}</span></button></td>}</tr>)}</tbody></table></div>;
}
export function ReportHistory({ kind }: { kind?: "estimate" }) {
  const t = useTranslations(), query = `/reports?limit=20${kind ? `&kind=${kind}` : ""}`, { data, setData, error: loadError } = useLoad<{ items: Item[]; nextCursor: string | null }>(query), [error, setError] = useState<ApiFailure | null>(null);
  const more = () => api<{ items: Item[]; nextCursor: string | null }>(`${query}&cursor=${encodeURIComponent(data!.nextCursor!)}`).then((n) => setData((d) => ({ items: [...(d?.items ?? []), ...n.items], nextCursor: n.nextCursor })), (e) => setError(asFailure(e)));
  const remove = async (r: Item) => { if (await askConfirm(t("report.deleteConfirm"))) api(`/reports/${r.id}`, { method: "DELETE", body: {} }).then(() => setData((d) => d && { ...d, items: d.items.filter((x) => x.id !== r.id) }), (e) => setError(asFailure(e))); };
  return <div className="grid gap-6"><h1 className="text-3xl">{t(kind ? "dash.estimates" : "dash.reports")}</h1><Failure error={loadError ?? error} />{data && (data.items.length ? <ReportTable rows={data.items} onDelete={remove} /> : <><p>{t(kind ? "dash.noEstimates" : "dash.noReports")}</p><Link className="btn btn-primary justify-self-start" href={kind ? "/tools/cost-calculator" : "/tools"}>{t("dash.startTool")}</Link></>)}{data?.nextCursor && <button type="button" className="btn btn-secondary justify-self-start" onClick={more}>{t("common.more")}</button>}</div>;
}
