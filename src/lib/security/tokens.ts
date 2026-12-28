import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

const mac = (purpose: string, value: string) => createHmac("sha256", env().TOKEN_HASH_SECRET).update(`${purpose}\0${value}`).digest();
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => mac("token", token).toString("hex");
/** Anonymous report token. Derived, so a retried request with the same idempotency key returns the same token without storing it. */
export const anonymousToken = (scope: string, key: string, payloadHash: string) => mac("anonymous", `${scope}\0${key}\0${payloadHash}`).toString("base64url");
export const ipKey = (ip: string) => mac("ip", ip).toString("hex").slice(0, 32);
export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canonical(x)]));
  return v;
}
export const payloadHash = (v: unknown) => sha256(JSON.stringify(canonical(v)));

export const FILE_URL_SECONDS = 300;
export function signFile(id: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + FILE_URL_SECONDS;
  return `/api/v1/files/${id}?exp=${exp}&sig=${mac("file", `${id}.${exp}`).toString("base64url")}`;
}
export function verifyFile(id: string, exp: string | null, sig: string | null, now = Date.now()) {
  if (!exp || !sig || !/^\d{1,12}$/.test(exp) || Number(exp) * 1000 < now) return false;
  const want = mac("file", `${id}.${exp}`), got = Buffer.from(sig, "base64url");
  return got.length === want.length && timingSafeEqual(got, want);
}
