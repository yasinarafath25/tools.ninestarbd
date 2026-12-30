import { randomBytes, randomUUID } from "node:crypto";
import type { AuthProvider, Session, SessionUser } from "./types";

interface Config { url: string; publicKey: string; secretKey: string }
interface TokenBody { access_token?: string; refresh_token?: string; user?: { id: string; email?: string }; id?: string; email?: string }

export function supabaseAuth(cfg: Config, fetcher: typeof fetch = fetch): AuthProvider {
  const call = async (path: string, init: { method?: string; body?: unknown; bearer?: string; admin?: boolean } = {}) => {
    const key = init.admin ? cfg.secretKey : cfg.publicKey;
    const res = await fetcher(`${cfg.url}/auth/v1${path}`, {
      method: init.method ?? "POST", signal: AbortSignal.timeout(8000),
      headers: { apikey: key, "content-type": "application/json", ...(init.bearer || init.admin ? { authorization: `Bearer ${init.bearer ?? key}` } : {}) },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    if (res.status >= 500) throw Object.assign(new Error("auth provider unavailable"), { code: "ECONNREFUSED" });
    return { status: res.status, ok: res.ok, body: (await res.json().catch(() => ({}))) as TokenBody & { error_code?: string } };
  };
  const session = (b: TokenBody): Session | null => (b.access_token ? { access: b.access_token, refresh: b.refresh_token } : null);
  const user = (u?: { id?: string; email?: string }): SessionUser | null => (u?.id ? { id: u.id, email: u.email ?? "" } : null);
  return {
    async createGuest() {
      const email = `guest-${randomUUID()}@guest.invalid`, password = randomBytes(32).toString("base64url");
      if (!(await call("/admin/users", { admin: true, body: { email, password, email_confirm: true } })).ok) throw new Error("guest rejected");
      const s = session((await call("/token?grant_type=password", { body: { email, password } })).body);
      if (!s) throw new Error("guest session rejected");
      return s;
    },
    async resolve(s) {
      const r = await call("/user", { method: "GET", bearer: s.access });
      const u = r.ok ? user(r.body) : null;
      if (u) return { user: u };
      if (!s.refresh) return null;
      const f = await call("/token?grant_type=refresh_token", { body: { refresh_token: s.refresh } });
      const next = f.ok ? session(f.body) : null, fresh = user(f.body.user);
      return next && fresh ? { user: fresh, rotated: next } : null;
    },
    async deleteUser(u) {
      return (await call(`/admin/users/${u.id}`, { method: "DELETE", admin: true })).ok;
    },
  };
}
