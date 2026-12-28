import { getTranslations } from "next-intl/server";
import { Alert, PageTitle } from "@/components/ui";
import { pageMeta } from "@/lib/seo";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) { const t = await getTranslations(); return pageMeta((await params).locale, "/terms", t("nav.terms"), t("legal.termsLead")); }
export default async function Page() {
  const t = await getTranslations();
  return <div className="wrap max-w-3xl!"><PageTitle title={t("nav.terms")} lead={t("legal.termsLead")} /><Alert tone="notice">{t("legal.draft")}</Alert>
    {(["a", "b", "c", "d"] as const).map((k) => <section key={k} className="mt-8"><h2 className="text-xl">{t(`legal.terms.${k}.t`)}</h2><p className="mt-2">{t(`legal.terms.${k}.b`)}</p></section>)}</div>;
}
