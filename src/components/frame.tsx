"use client";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { Alert } from "@/components/ui";
import { Link, usePathname } from "@/i18n/routing";
import { ownerKnown } from "@/lib/client/owner";
import { api, type ApiFailure } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";
import { ensureGuest, type Me } from "@/lib/client/guest";

/** Side navigation for private areas. "user" needs nothing from the visitor: the browser gets its own space on the first visit. Convenience only: the server checks every request itself. */
export function Frame({ label, items, need, children }: { label: string; items: { href: string; label: string }[]; need: "user" | "staff" | "admin"; children: ReactNode }) {
  const t = useTranslations(), path = usePathname(), [state, setState] = useState<"wait" | "ok" | "denied">("wait"), [error, setError] = useState<ApiFailure | null>(null);
  useEffect(() => { let on = true; void (need === "user" ? ensureGuest().then(() => true) : ownerKnown().then(() => api<Me>("/me")).then((m) => (need === "staff" && !!m.role) || m.role === "admin")).then((ok) => on && setState(ok ? "ok" : "denied")).catch((e) => { if (on) { setError(asFailure(e)); setState("denied"); } }); return () => { on = false; }; }, [need]);
  return (
    <div className="wrap grid gap-8 pt-8 lg:grid-cols-[200px_1fr]">
      <nav aria-label={label}><ul className="flex flex-wrap gap-1 lg:flex-col">{items.map((i) => { const on = path === i.href || (i.href.split("/").length > 2 && path.startsWith(`${i.href}/`)); return <li key={i.href}><Link href={i.href} aria-current={on ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg px-3 ${on ? "bg-ink font-semibold text-ground" : "hover:bg-track"}`}>{i.label}</Link></li>; })}</ul></nav>
      <div className="min-w-0">{state === "ok" ? children : state === "wait" ? <p role="status">{t("common.loading")}</p> : error ? <Failure error={error} /> : <Alert>{t("errors.FORBIDDEN")}</Alert>}</div>
    </div>
  );
}
