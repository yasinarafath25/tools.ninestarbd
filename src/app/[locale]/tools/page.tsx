import { getTranslations } from "next-intl/server";
import { ToolCards } from "@/components/tool-cards";
import { PageTitle } from "@/components/ui";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations("tools");
  return pageMeta((await params).locale, "/tools", t("indexTitle"), t("indexLead"));
}
export default async function Tools() {
  const t = await getTranslations("tools");
  return <div className="wrap"><PageTitle title={t("indexTitle")} lead={t("indexLead")} /><ToolCards level="h2" /></div>;
}
