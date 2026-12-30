"use client";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { Alert } from "@/components/ui";
import type { Me } from "@/components/account-nav";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { ownerKnown } from "@/lib/client/owner";
import { api } from "@/lib/client/api";

/** Side navigation for signed-in areas. Convenience only: the server checks every request itself. */
export function Frame({ label, items, need, children }: { label: string; items: { href: string; label: string }[]; need: "user" | "staff" | "admin"; children: ReactNode }) {
  const t = useTranslations(), path = usePathname(), router = useRouter(), [state, setState] = useState<"wait" | "ok" | "denied">("wait");
  useEffect(() => { let on = true; void (need === "user" ? Promise.resolve() : ownerKnown()).then(() => api<Me>("/me")).then((m) => { if (!on) return; if (!m.user) router.replace(`/sign-in?next=${path}`); else setState(need === "user" || (need === "staff" && m.role) || m.role === "admin" ? "ok" : "denied"); }).catch(() => on && setState("denied")); return () => { on = false; }; }, [need, path, router]);
  return (
    <div className="wrap grid gap-8 pt-8 lg:grid-cols-[200px_1fr]">
      <nav aria-label={label}><ul className="flex flex-wrap gap-1 lg:flex-col">{items.map((i) => { const on = path === i.href || (i.href.split("/").length > 2 && path.startsWith(`${i.href}/`)); return <li key={i.href}><Link href={i.href} aria-current={on ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg px-3 ${on ? "bg-ink font-semibold text-ground" : "hover:bg-track"}`}>{i.label}</Link></li>; })}</ul></nav>
      <div className="min-w-0">{state === "ok" ? children : state === "wait" ? <p role="status">{t("common.loading")}</p> : <Alert>{t("errors.FORBIDDEN")}</Alert>}</div>
    </div>
  );
}
