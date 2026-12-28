import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/ui";
import { pageMeta } from "@/lib/seo";
import { SignIn } from "./sign-in";
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) { const t = await getTranslations("auth"); return pageMeta((await params).locale, "/sign-in", t("signInTitle"), t("lead"), false); }
export default async function Page() { const t = await getTranslations("auth"); return <div className="wrap max-w-lg!"><PageTitle title={t("signInTitle")} lead={t("lead")} /><SignIn /></div>; }
