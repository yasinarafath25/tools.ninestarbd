"use client";
import { useTranslations } from "next-intl";
import { ProposalTable, type Row } from "@/features/proposal/list";
import { Link } from "@/i18n/routing";
import { Failure } from "@/lib/client/errors";
import { useLoad } from "@/lib/client/use-load";
import { type Item, ReportTable } from "./reports";
export function Overview() {
  const t = useTranslations(), r = useLoad<{ items: Item[] }>("/reports?limit=5"), p = useLoad<{ items: Row[] }>("/proposals?limit=5");
  return <div className="grid gap-10"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">{t("dash.overview")}</h1><Link className="btn btn-primary" href="/tools">{t("dash.startTool")}</Link></div><Failure error={r.error ?? p.error} />
    <section><h2 className="mb-2 text-xl">{t("dash.latest")}</h2>{r.data && (r.data.items.length ? <ReportTable rows={r.data.items} /> : <p>{t("dash.noReports")}</p>)}</section><section><h2 className="mb-2 text-xl">{t("dash.latestProposals")}</h2>{p.data && (p.data.items.length ? <ProposalTable rows={p.data.items} /> : <p><Link className="link" href="/dashboard/proposals">{t("proposal.new")}</Link></p>)}</section></div>;
}
