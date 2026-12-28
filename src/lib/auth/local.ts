import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { asService } from "@/lib/db";
import { env } from "@/lib/env";
import { hashToken, newToken } from "@/lib/security/tokens";
import { type AuthProvider, EmailTaken } from "./types";

const scrypt = promisify(scryptCb) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}:${(await scrypt(password, salt, 64)).toString("base64")}`;
}
async function verify(password: string, stored: string) {
  const [s = "", h = ""] = stored.split(":");
  const want = Buffer.from(h, "base64"), got = await scrypt(password, Buffer.from(s, "base64"), 64);
  return want.length === got.length && timingSafeEqual(want, got);
}
const DUMMY = `${Buffer.alloc(16).toString("base64")}:${Buffer.alloc(64).toString("base64")}`;

/** Development stand-in for Supabase Auth. Refuses to exist outside APP_ENV=local. */
export function localAuth(): AuthProvider {
  if (env().APP_ENV !== "local") throw new Error("local auth is disabled outside APP_ENV=local");
  const open = async (userId: string) => {
    const access = newToken();
    await asService((tx) => tx.query("insert into auth.local_sessions values ($1,$2, now() + interval '7 days')", [hashToken(access), userId]));
    return { access };
  };
  const check = async (email: string, password: string) => {
    const u = await asService((tx) => tx.one<{ id: string; encrypted_password: string }>("select id, encrypted_password from auth.users where email=$1", [email]));
    return (await verify(password, u?.encrypted_password ?? DUMMY)) && u ? u.id : null;
  };
  return {
    async signUp(email, password) {
      const hash = await hashPassword(password);
      const u = await asService((tx) => tx.one<{ id: string }>("insert into auth.users (email, encrypted_password) values ($1,$2) on conflict do nothing returning id", [email, hash]));
      if (!u) throw new EmailTaken();
      return { session: await open(u.id) };
    },
    async signIn(email, password) { const id = await check(email, password); return id ? open(id) : null; },
    async signOut(s) { await asService((tx) => tx.query("delete from auth.local_sessions where token_hash=$1", [hashToken(s.access)])); },
    async resolve(s) {
      const user = await asService((tx) => tx.one<{ id: string; email: string }>("select u.id, u.email from auth.local_sessions s join auth.users u on u.id=s.user_id where s.token_hash=$1 and s.expires_at > now()", [hashToken(s.access)]));
      return user && { user };
    },
    async deleteUser(user, password) {
      if ((await check(user.email, password)) !== user.id) return false;
      await asService((tx) => tx.query("delete from auth.users where id=$1", [user.id]));
      return true;
    },
  };
}
