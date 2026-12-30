import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ToolGem } from "@/components/tool-icon";
import { TOOL_PANELS } from "@/features/panels";
import { Link } from "@/i18n/routing";
import { pageMeta } from "@/lib/seo";
import { settings, toolState } from "@/lib/settings";
import { TOOLS } from "@/lib/tools";
import { Alert, PageTitle } from "@/components/ui";

type Props = { params: Promise<{ locale: string; tool: string }> };
const find = (slug: string) => TOOLS.find((x) => x.slug === slug) ?? notFound();
export async function generateMetadata({ params }: Props) {
  const { locale, tool } = await params, { key, slug } = find(tool), t = await getTranslations("tools");
  return pageMeta(locale, `/tools/${slug}`, t(`${key}.name`), t(`${key}.short`));
}
export default async function ToolPage({ params }: Props) {
  const { tool, locale } = await params, { key } = find(tool), t = await getTranslations("tools"), state = await toolState(key), { announcement: a } = await settings(), message = a[locale as "en"] || a.en;
  const Panel = TOOL_PANELS[key];
  return (
    <div className="wrap"><div className="flex flex-wrap items-center gap-x-6 pt-10 md:flex-nowrap md:pt-14"><ToolGem tool={key} /><div className="[&>div]:pt-4! md:[&>div]:pt-0!"><PageTitle title={t(`${key}.name`)} lead={t(`${key}.purpose`)} /></div></div>
      {message && <div className="mb-5"><Alert tone="notice">{message}</Alert></div>}
      {state === "open" ? <Panel /> : state === "closed" ? <Alert tone="notice">{(await getTranslations("control"))("toolClosed")}</Alert> : <Alert tone="notice"><strong>{t("soon")}.</strong> {t("soonText")}</Alert>}
      <div className="mt-14 grid gap-10 md:grid-cols-[2fr_1fr]">
        <section><h2 className="text-xl">{t("faq")}</h2>{(["1", "2"] as const).map((n) => <details key={n} className="border-b border-line"><summary className="min-h-11 py-3 font-semibold">{t(`${key}.q${n}`)}</summary><p className="pb-4 text-muted">{t(`${key}.a${n}`)}</p></details>)}
          <h2 className="mt-8 text-xl">{t("privacyTitle")}</h2><p className="mt-2 text-muted">{t("privacyAnon")}</p></section>
        <nav aria-labelledby="related"><h2 id="related" className="text-xl">{t("related")}</h2><ul>{TOOLS.filter((x) => x.key !== key).map((x) => <li key={x.key}><Link className="link flex min-h-11 items-center" href={`/tools/${x.slug}`}>{t(`${x.key}.name`)}</Link></li>)}</ul></nav>
      </div></div>
  );
}
