import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { env } from "@/lib/env";
import { NEEDS_WORKER, TOOLS } from "@/lib/tools";
import { ToolGem } from "./tool-icon";

/** Every tool as one large button: the whole card is the link. */
export async function ToolCards({ level }: { level: "h2" | "h3" }) {
  const t = await getTranslations("tools"), H = level;
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-6">{TOOLS.map(({ key, slug }, i) => {
      const soon = !env().WORKER_ENABLED && NEEDS_WORKER.includes(key);
      return (
        <li key={key} className={`${i < 2 ? "lg:col-span-3" : "lg:col-span-2"} ${i === 4 ? "sm:col-span-2" : ""}`}>
          <Link href={`/tools/${slug}`} className={`tool-card tool-${key}`}>
            <span className="flex items-start justify-between gap-3"><ToolGem tool={key} /><span className={`tool-tag ${soon ? "is-soon" : ""}`}>{t(soon ? "soon" : key === "proposal" ? "account" : "free")}</span></span>
            <H className="mt-5 text-xl">{t(`${key}.name`)}</H><span className="mt-1 block flex-1 text-muted">{t(`${key}.short`)}</span>
            <span className="tool-open">{t("open")}<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="rtl:-scale-x-100"><path d="M4 10h12M11 5l5 5-5 5" /></svg></span>
          </Link></li>); })}</ul>
  );
}
