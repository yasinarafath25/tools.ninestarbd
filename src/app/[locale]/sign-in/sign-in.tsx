"use client";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Alert, Field } from "@/components/ui";
import { useRouter } from "@/i18n/routing";
import { api, type ApiFailure } from "@/lib/client/api";
import { asFailure, Failure } from "@/lib/client/errors";

export function SignIn() {
  const t = useTranslations("auth"), e = useTranslations("errors"), router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in"), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false), [error, setError] = useState<ApiFailure | null>(null);
  async function submit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault(); setBusy(true); setError(null);
    const f = new FormData(ev.currentTarget);
    try {
      const r = await api<{ signedIn: boolean }>(mode === "in" ? "/auth/sign-in" : "/auth/sign-up", { body: { email: f.get("email"), password: f.get("password") } });
      if (r.signedIn) {
        const next = new URLSearchParams(location.search).get("next");
        router.push(next && /^\/(dashboard|admin|reports)[\w/-]*$/.test(next) ? next : "/dashboard");
      } else setConfirm(true);
    } catch (x) { setError(asFailure(x)); } finally { setBusy(false); }
  }
  if (confirm) return <Alert tone="ok">{t("checkEmail")}</Alert>;
  return (
    <form onSubmit={submit} className="card grid gap-5" noValidate>
      {mode === "up" && <h2 className="text-xl">{t("signUpTitle")}</h2>}
      <Failure error={error} />
      <Field id="email" label={t("email")} error={error?.fieldErrors.email && e("email")}>{(a) => <input {...a} name="email" type="email" autoComplete="email" dir="ltr" className="input" required />}</Field>
      <Field id="password" label={t("password")} hint={mode === "up" ? t("passwordHint") : undefined} error={error?.fieldErrors.password && t("passwordHint")}>{(a) => <input {...a} name="password" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} dir="ltr" className="input" required />}</Field>
      <button className="btn btn-primary" disabled={busy}>{t(mode === "in" ? "signInTitle" : "signUpTitle")}</button>
      <button type="button" className="btn btn-quiet" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(null); }}>{t(mode === "in" ? "toSignUp" : "toSignIn")}</button>
    </form>
  );
}
