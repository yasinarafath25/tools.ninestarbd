import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/ui";
import { ContactForm } from "@/features/leads/contact-form";
import { pageMeta } from "@/lib/seo";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) { const t = await getTranslations(); return pageMeta((await params).locale, "/contact", t("nav.contact"), t("legal.contactLead")); }
export default async function Page() {
  const t = await getTranslations();
  return <div className="wrap max-w-3xl!"><PageTitle title={t("nav.contact")} lead={t("legal.contactLead")} /><ContactForm /><p className="mt-6"><a className="link" dir="ltr" href="mailto:contact@ninestarbd.com">contact@ninestarbd.com</a></p></div>;
}
