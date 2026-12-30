"use client";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Me } from "@/components/account-nav";
import { PdfButton } from "@/components/pdf-button";
import { Alert } from "@/components/ui";
import { buildDoc } from "@/features/docs";
import { Link, useRouter } from "@/i18n/routing";
import { askConfirm } from "@/lib/client/confirm";
import { api, type ApiFailure, forgetToken, tokenFor } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";
import { useKit } from "@/lib/client/use-kit";
import type { ReportView as Data } from "@/lib/report/types";
import { ReportView } from "@/lib/report/view";
import { TOOLS } from "@/lib/tools";

const TOOL = { website: "website", business: "business", estimate: "calculator", competitor: "competitor" } as const;
export function ReportScreen({ id }: { id: string }) {
  const t = useTranslations(), kit = useKit(), router = useRouter();
  const [report, setReport] = useState<(Data & { owned: boolean }) | null>(null), [error, setError] = useState<ApiFailure | null>(null), [signedIn, setSignedIn] = useState(false), [claimed, setClaimed] = useState(false);
  const load = useCallback(() => api<Data & { owned: boolean }>(`/reports/${id}`, { token: tokenFor(id) }).then(setReport, (e) => setError(asFailure(e))), [id]);
  useEffect(() => { void load(); api<Me>("/me").then((m) => setSignedIn(!!m.user)).catch(() => undefined); }, [load]);
  const doc = useMemo(() => report && buildDoc(kit, report), [report, kit]);
  if (error && !report) return <div><h1 className="sr-only">{t("errors.NOT_FOUND")}</h1><Failure error={error} /><Link className="btn btn-primary mt-4" href="/tools">{t("report.rerun")}</Link></div>;
  if (!report || !doc) return <p role="status">{t("common.loading")}</p>;
  const tool = TOOLS.find((x) => x.key === TOOL[report.kind])!;
  return (
    <div className="grid gap-8">
      <div className="no-print flex flex-wrap items-center gap-3">
        <PdfButton path={`/reports/${id}/pdf`} token={tokenFor(id)} />
        {!report.owned && (signedIn ? <button type="button" className="btn btn-secondary" onClick={() => api(`/reports/${id}/claim`, { body: {}, token: tokenFor(id) }).then(() => { forgetToken(id); setClaimed(true); return load(); }).catch((e) => setError(asFailure(e)))}>{t("report.claim")}</button> : <Link className="btn btn-secondary" href={`/sign-in?next=/reports/${id}`}>{t("report.signInToSave")}</Link>)}
        <Link className="btn btn-secondary" href={report.kind === "business" ? `/tools/${tool.slug}?from=${id}` : `/tools/${tool.slug}`}>{t(report.kind === "business" ? "business.editAnswers" : "report.rerun")}</Link>
        <button type="button" className="btn btn-danger" onClick={async () => { if (await askConfirm(t("report.deleteConfirm"))) api(`/reports/${id}`, { method: "DELETE", body: {}, token: tokenFor(id) }).then(() => { forgetToken(id); router.push("/tools"); }).catch((e) => setError(asFailure(e))); }}>{t("common.delete")}</button>
        <p className="text-sm text-muted">{t("report.expires", { date: kit.date(report.expiresAt, true) })}</p>
      </div>
      <Failure error={error} />{claimed && <Alert tone="ok">{t("report.claimed")}</Alert>}
      <ReportView doc={doc} />
      <div className="no-print border-t border-line pt-8"><h2 className="text-xl">{t("home.serviceTitle")}</h2><p className="mt-1 text-muted">{t("home.serviceBody")}</p><Link className="btn btn-secondary mt-4" href={`/contact?report=${id}`}>{t("report.consult")}</Link></div>
    </div>
  );
}
