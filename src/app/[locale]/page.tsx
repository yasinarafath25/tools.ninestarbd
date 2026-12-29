import { getTranslations } from "next-intl/server";
import { ToolCards } from "@/components/tool-cards";
import { HeroPreview } from "@/features/demo";
import { Link } from "@/i18n/routing";
import { env } from "@/lib/env";
import { pageMeta } from "@/lib/seo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const t = await getTranslations();
  return pageMeta((await params).locale, "", `${t("brand.product")} · ${t("brand.name")}`, t("meta.description"));
}
export default async function Home() {
  const t = await getTranslations(), scans = env().WORKER_ENABLED;
  return (
    <>
      <section className="hero"><div className="wrap grid items-center gap-12 py-14 md:py-20 lg:grid-cols-[1.15fr_1fr]">
        <div><h1 className="text-4xl md:text-5xl">{t("home.title")}</h1><p className="mt-6 max-w-xl text-lg text-[#d5e6dd]">{t("home.lead")}</p>
          <div className="mt-8 flex flex-wrap gap-3">{scans && <Link className="btn btn-gold" href="/tools/website-auditor">{t("home.ctaPrimary")}</Link>}<Link className={`btn ${scans ? "btn-glass" : "btn-gold"}`} href="/tools">{t("home.ctaSecondary")}</Link></div></div>
        <HeroPreview />
      </div></section>
      <section className="wrap py-16"><h2 className="mb-8 text-2xl md:text-3xl">{t("home.toolsTitle")}</h2><ToolCards level="h3" /></section>
      <section className="border-y border-line bg-paper py-16"><div className="wrap"><h2 className="text-2xl md:text-3xl">{t("home.howTitle")}</h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-3">{(["a", "b", "c"] as const).map((k, i) => <li key={k} className="raised"><span className="step-bead" aria-hidden="true">{new Intl.NumberFormat(t("common.numberLocale")).format(i + 1)}</span><h3 className="mt-4 text-lg">{t(`home.how.${k}.title`)}</h3><p className="mt-2 text-muted">{t(`home.how.${k}.body`)}</p></li>)}</ol></div></section>
      <section className="wrap py-16"><div className="raised md:p-10"><h2 className="text-2xl">{t("home.limitsTitle")}</h2>
        <ul className="mt-4 grid list-disc gap-x-10 gap-y-3 ps-5 md:grid-cols-2">{(["a", "b", "c", "d"] as const).map((k) => <li key={k}>{t(`home.limits.${k}`)}</li>)}</ul></div></section>
      <section className="wrap"><div className="hero flex flex-wrap items-center justify-between gap-6 rounded-3xl p-8 md:p-10"><div><h2 className="text-2xl">{t("home.serviceTitle")}</h2><p className="mt-2 max-w-xl text-[#d5e6dd]">{t("home.serviceBody")}</p></div><Link className="btn btn-gold" href="/contact">{t("home.serviceCta")}</Link></div></section>
    </>
  );
}
