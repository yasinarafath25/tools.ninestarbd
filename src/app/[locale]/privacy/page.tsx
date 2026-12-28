import { getTranslations } from "next-intl/server";
import { Alert, PageTitle } from "@/components/ui";
import { pageMeta } from "@/lib/seo";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) { const t = await getTranslations(); return pageMeta((await params).locale, "/privacy", t("nav.privacy"), t("legal.privacyLead")); }
export default async function Page() {
  const t = await getTranslations();
  return <div className="wrap max-w-3xl!"><PageTitle title={t("nav.privacy")} lead={t("legal.privacyLead")} /><Alert tone="notice">{t("legal.draft")}</Alert>
    {(["a", "b", "c", "d"] as const).map((k) => <section key={k} className="mt-8"><h2 className="text-xl">{t(`legal.privacy.${k}.t`)}</h2><p className="mt-2">{t(`legal.privacy.${k}.b`)}</p></section>)}</div>;
}
