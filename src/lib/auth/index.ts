import type { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { localAuth } from "./local";
import { supabaseAuth } from "./supabase";
import type { AuthProvider, Session } from "./types";
export * from "./types";

let provider: AuthProvider | undefined;
export function authProvider(): AuthProvider {
  const e = env();
  return (provider ??= e.SUPABASE_URL ? supabaseAuth({ url: e.SUPABASE_URL, publicKey: e.SUPABASE_PUBLISHABLE_KEY!, secretKey: e.SUPABASE_SECRET_KEY! }) : localAuth());
}
const ACCESS = "nst_at", REFRESH = "nst_rt";
export function readSession(req: NextRequest): Session | null {
  const access = req.cookies.get(ACCESS)?.value, refresh = req.cookies.get(REFRESH)?.value;
  return access || refresh ? { access: access ?? "", refresh } : null;
}
const base = () => ({ httpOnly: true, sameSite: "lax" as const, secure: env().APP_URL.startsWith("https://"), path: "/" });
export function writeSession(res: NextResponse, s: Session) {
  res.cookies.set(ACCESS, s.access, { ...base(), maxAge: 7 * 86400 });
  if (s.refresh) res.cookies.set(REFRESH, s.refresh, { ...base(), maxAge: 365 * 86400, path: "/api/v1" });
}
export function clearSession(res: NextResponse) {
  res.cookies.set(ACCESS, "", { ...base(), maxAge: 0 });
  res.cookies.set(REFRESH, "", { ...base(), maxAge: 0, path: "/api/v1" });
}
