import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
export default function NotFound() { const t = useTranslations(); return <div className="wrap py-20"><h1 className="text-3xl">{t("common.notFound")}</h1><Link className="btn btn-primary mt-6" href="/">{t("nav.home")}</Link></div>; }
