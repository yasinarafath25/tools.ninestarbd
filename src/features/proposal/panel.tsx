import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
export async function ProposalPanel() {
  const t = await getTranslations("proposal");
  return <div className="card flex flex-wrap items-center justify-between gap-4"><p>{t("needAccount")}</p><Link className="btn btn-primary" href="/dashboard/proposals">{t("open")}</Link></div>;
}
