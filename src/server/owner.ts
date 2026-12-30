import { asService, asUser, type Tx } from "@/lib/db";
import { env } from "@/lib/env";
import { sha256 } from "@/lib/security/tokens";

/**
 * The company website's own admin. That site checks its login; this one only asks it who the token belongs to.
 * The owner has no account here, so `OWNER` stands in for a user id and work runs under the service role.
 */
export const OWNER = "owner";
export const ownerApi = () => env().MAIN_API_URL ?? (env().APP_ENV === "production" ? "https://ninestar-technology-backend.mdyasinarafath20.workers.dev" : null);
const known = new Map<string, number>(), KEEP_MS = 60_000;
export const forgetOwners = () => known.clear();
export async function isOwner(token: string): Promise<boolean> {
  const api = ownerApi(); if (!api || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) || token.length > 4000) return false;
  const id = sha256(token), until = known.get(id); if (until && until > Date.now()) return true;
  known.delete(id);
  try {
    const r = await fetch(`${api}/api/v1/auth/me`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000), cache: "no-store", redirect: "error" });
    const b = r.ok ? ((await r.json()) as { success?: boolean; user?: { role?: string } }) : null; if (b?.success !== true || b.user?.role !== "admin") return false;
    if (known.size > 100) known.clear(); known.set(id, Date.now() + KEEP_MS); return true;
  } catch { return false; }
}
/** Staff work under row level security. The owner was confirmed by the main site and sees everything staff may see. */
export const asStaff = <T>(id: string, fn: (tx: Tx) => Promise<T>) => (id === OWNER ? asService(fn) : asUser(id, fn));
