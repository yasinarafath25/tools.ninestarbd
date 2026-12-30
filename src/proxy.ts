import createMiddleware from "next-intl/middleware";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { adminPanel, frameParents, isAdminPage, mainSite, toMain } from "./lib/main-site";

const intl = createMiddleware(routing);
export default function proxy(req: NextRequest) {
  // Opened as a page of its own: continue inside the main website. In a frame the browser sends "iframe" instead.
  const main = mainSite(), path = req.nextUrl.pathname;
  if (main && req.headers.get("sec-fetch-dest") === "document" && /^\/(en|bn)\/./.test(path)) return NextResponse.redirect(toMain(main, path) + req.nextUrl.search, 307);
  const nonce = btoa(crypto.randomUUID()), dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self'", `connect-src 'self'${dev ? " ws:" : ""}`,
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", `frame-ancestors ${[...frameParents(), ...(isAdminPage(path) ? [adminPanel()] : [])].filter(Boolean).join(" ") || "'none'"}`,
  ].join("; ");
  req.headers.set("x-nonce", nonce);
  req.headers.set("content-security-policy", csp);
  const res = intl(req);
  res.headers.set("content-security-policy", csp);
  return res;
}
export const config = { matcher: ["/((?!api|_next|.*\\..*).*)"] };
