import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Link } from "@/i18n/routing";
import { AccountNav } from "./account-nav";
import { LocaleSwitch } from "./locale-switch";

const Mark = () => (
  <svg viewBox="0 0 40 40" width="36" height="36" aria-hidden="true"><path fill="#0b6b4e" d="M20 1l4.3 9.6 9.9-3.7-3.7 9.9L40 20l-9.5 3.2 3.7 9.9-9.9-3.7L20 39l-4.3-9.6-9.9 3.7 3.7-9.9L0 20l9.5-3.2-3.7-9.9 9.9 3.7z" /><circle cx="20" cy="20" r="5" fill="#cf2338" /></svg>
);
export async function Shell({ children, portfolio }: { children: ReactNode; portfolio?: string }) {
  const t = await getTranslations();
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="btn btn-primary sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-10">{t("nav.skip")}</a>
      <header className="border-b border-line bg-paper">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
          <Link href="/" className="flex min-h-11 items-center gap-3"><Mark /><span className="leading-tight"><span className="block font-display font-bold">{t("brand.name")}</span><span className="block text-sm text-muted">{t("brand.product")}</span></span></Link>
          <nav aria-label={t("nav.main")} className="flex flex-wrap items-center gap-x-2 gap-y-2">
            <Link className="btn btn-quiet" href="/tools">{t("nav.tools")}</Link>
            {portfolio && <a className="btn btn-quiet" href={portfolio}>{t("nav.portfolio")}</a>}
            <LocaleSwitch /><AccountNav />
          </nav>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1 pb-20 outline-none">{children}</main>
      <footer className="border-t border-line bg-ink text-ground">
        <div className="wrap flex flex-wrap items-center justify-between gap-4 py-8">
          <div><p className="font-display font-bold">{t("brand.name")}</p><p className="max-w-md text-track">{t("footer.note")}</p></div>
          <nav aria-label={t("nav.menu")} className="flex flex-wrap gap-x-6">{(["contact", "privacy", "terms"] as const).map((k) => <Link key={k} href={`/${k}`} className="flex min-h-11 items-center underline underline-offset-4 focus-visible:outline-ground">{t(`nav.${k}`)}</Link>)}</nav>
        </div>
      </footer>
    </div>
  );
}
