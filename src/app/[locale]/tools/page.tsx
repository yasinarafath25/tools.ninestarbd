import { getTranslations } from "next-intl/server";
import { ToolIcon } from "@/components/tool-icon";
import { PageTitle } from "@/components/ui";
import { Link } from "@/i18n/routing";
import { pageMeta } from "@/lib/seo";
import { env } from "@/lib/env";
import { NEEDS_WORKER, TOOLS } from "@/lib/tools";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations("tools");
  return pageMeta((await params).locale, "/tools", t("indexTitle"), t("indexLead"));
}
export default async function Tools() {
  const t = await getTranslations("tools");
  return (
    <div className="wrap"><PageTitle title={t("indexTitle")} lead={t("indexLead")} />
      <ul className="grid gap-4 md:grid-cols-2">{TOOLS.map(({ key, slug }) => (
        <li key={key} className="card flex flex-col gap-3"><ToolIcon tool={key} /><h2 className="text-xl">{t(`${key}.name`)}</h2><p className="flex-1 text-muted">{t(`${key}.short`)}</p>
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm">{t(!env().WORKER_ENABLED && NEEDS_WORKER.includes(key) ? "soon" : key === "proposal" ? "account" : "free")}</span><Link className="btn btn-secondary" href={`/tools/${slug}`}>{t("open")}<span className="sr-only">: {t(`${key}.name`)}</span></Link></div></li>))}</ul></div>
  );
}
