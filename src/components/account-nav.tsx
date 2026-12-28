"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { api } from "@/lib/client/api";

export interface Me { user: { id: string; email: string } | null; role: "admin" | "support" | null; displayName: string }
export function AccountNav() {
  const t = useTranslations("nav"), path = usePathname(), router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => { let on = true; api<Me>("/me").then((m) => on && setMe(m)).catch(() => undefined); return () => { on = false; }; }, [path]);
  if (!me?.user) return <Link className="btn btn-secondary" href="/sign-in">{t("signIn")}</Link>;
  return (
    <div className="flex flex-wrap items-center gap-x-1">
      {me.role && <Link className="btn btn-quiet" href="/admin">{t("admin")}</Link>}
      <Link className="btn btn-quiet" href="/dashboard">{t("dashboard")}</Link>
      <button type="button" className="btn btn-secondary" onClick={async () => { await api("/auth/sign-out", { body: {} }); setMe(null); router.push("/"); }}>{t("signOut")}</button>
    </div>
  );
}
