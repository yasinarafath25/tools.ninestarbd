import { getTranslations } from "next-intl/server";
export default async function Page() { const t = await getTranslations(); return <h1 className="text-3xl">{t("dash.overview")}</h1>; }
