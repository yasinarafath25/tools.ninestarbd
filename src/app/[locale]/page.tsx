import { getTranslations } from "next-intl/server";
import { ToolIcon } from "@/components/tool-icon";
import { Link } from "@/i18n/routing";
import { pageMeta } from "@/lib/seo";
import { env } from "@/lib/env";
import { NEEDS_WORKER, TOOLS } from "@/lib/tools";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations();
  return pageMeta((await params).locale, "", `${t("brand.product")} · ${t("brand.name")}`, t("meta.description"));
}
export default async function Home() {
  const t = await getTranslations();
  return (
    <>
      <section className="wrap py-14 md:py-24">
        <h1 className="max-w-4xl text-4xl md:text-6xl">{t("home.title")}</h1>
        <p className="mt-6 max-w-2xl text-lg text-muted md:text-xl">{t("home.lead")}</p>
        <div className="mt-8 flex flex-wrap gap-3">{env().WORKER_ENABLED && <Link className="btn btn-primary" href="/tools/website-auditor">{t("home.ctaPrimary")}</Link>}<Link className={`btn ${env().WORKER_ENABLED ? "btn-secondary" : "btn-primary"}`} href="/tools">{t("home.ctaSecondary")}</Link></div>
      </section>
      <section className="border-y border-line bg-paper py-14"><div className="wrap">
        <h2 className="text-2xl md:text-3xl">{t("home.toolsTitle")}</h2>
        <ul className="mt-6 divide-y divide-line">{TOOLS.map(({ key, slug }) => (
          <li key={key} className="grid items-center gap-x-6 gap-y-2 py-6 md:grid-cols-[32px_1fr_2fr_auto]">
            <ToolIcon tool={key} /><h3 className="text-xl">{t(`tools.${key}.name`)}</h3><p className="text-muted">{t(`tools.${key}.short`)}{!env().WORKER_ENABLED && NEEDS_WORKER.includes(key) && <strong className="block text-ink">{t("tools.soon")}</strong>}</p>
            <Link className="btn btn-quiet justify-self-start" href={`/tools/${slug}`}>{t("tools.open")}<span className="sr-only">: {t(`tools.${key}.name`)}</span></Link>
          </li>))}</ul>
      </div></section>
      <section className="wrap py-14"><h2 className="text-2xl md:text-3xl">{t("home.howTitle")}</h2>
        <ol className="mt-6 grid gap-8 md:grid-cols-3">{(["a", "b", "c"] as const).map((k) => <li key={k} className="border-t-2 border-sun pt-4"><h3 className="text-lg">{t(`home.how.${k}.title`)}</h3><p className="mt-2 text-muted">{t(`home.how.${k}.body`)}</p></li>)}</ol></section>
      <section className="wrap pb-14"><div className="card md:p-10"><h2 className="text-2xl">{t("home.limitsTitle")}</h2>
        <ul className="mt-4 grid list-disc gap-x-10 gap-y-3 ps-5 md:grid-cols-2">{(["a", "b", "c", "d"] as const).map((k) => <li key={k}>{t(`home.limits.${k}`)}</li>)}</ul></div></section>
      <section className="wrap flex flex-wrap items-center justify-between gap-6 border-t border-line pt-12"><div><h2 className="text-2xl">{t("home.serviceTitle")}</h2><p className="mt-2 max-w-xl text-muted">{t("home.serviceBody")}</p></div><Link className="btn btn-primary" href="/contact">{t("home.serviceCta")}</Link></section>
    </>
  );
}
