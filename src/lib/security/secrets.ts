import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { env } from "@/lib/env";
const key = () => createHmac("sha256", env().TOKEN_HASH_SECRET).update("settings\0v1").digest();
export function seal(plain: string): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv), body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}
/** Null when the text was changed or the app's secret was replaced. The key must then be entered again. */
export function unseal(sealed: string | null): string | null {
  const [v, iv, tag, body] = (sealed ?? "").split("."); if (v !== "v1" || !iv || !tag || !body) return null;
  try { const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url")); d.setAuthTag(Buffer.from(tag, "base64url")); return d.update(Buffer.from(body, "base64url"), undefined, "utf8") + d.final("utf8"); } catch { return null; }
}
