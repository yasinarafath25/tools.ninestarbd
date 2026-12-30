import { randomUUID } from "node:crypto";
import { asService } from "@/lib/db";
import { env } from "@/lib/env";
import { hashToken, newToken } from "@/lib/security/tokens";
import type { AuthProvider } from "./types";

/** Development stand-in for Supabase Auth. Refuses to exist outside APP_ENV=local. */
export function localAuth(): AuthProvider {
  if (env().APP_ENV !== "local") throw new Error("local auth is disabled outside APP_ENV=local");
  return {
    async createGuest() {
      const access = newToken();
      await asService(async (tx) => {
        const u = await tx.one<{ id: string }>("insert into auth.users (email, encrypted_password) values ($1,'none') returning id", [`guest-${randomUUID()}@guest.invalid`]);
        await tx.query("insert into auth.local_sessions values ($1,$2, now() + interval '7 days')", [hashToken(access), u!.id]);
      });
      return { access };
    },
    async resolve(s) {
      const user = await asService((tx) => tx.one<{ id: string; email: string }>("select u.id, u.email from auth.local_sessions s join auth.users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at > now()", [hashToken(s.access)]));
      return user && { user };
    },
    async deleteUser(user) { await asService((tx) => tx.query("delete from auth.users where id=$1", [user.id])); return true; },
  };
}
