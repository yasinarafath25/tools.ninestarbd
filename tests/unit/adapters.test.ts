import { createServer, type IncomingMessage } from "node:http";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { EmailTaken } from "@/lib/auth/types";
import { supabaseAuth } from "@/lib/auth/supabase";
import { parseEnv } from "@/lib/env";
import { redact } from "@/lib/log";
import { signFile, verifyFile } from "@/lib/security/tokens";
import { supabaseStorage } from "@/lib/storage";

// Contract tests against a local stand-in for the documented Supabase endpoints. They do not prove a live project works.
const seen: { method: string; url: string; auth?: string; apikey?: string; body: string }[] = [];
let reply: (r: IncomingMessage, body: string) => { status?: number; json?: unknown; bytes?: Buffer };
const server = createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)).on("end", () => { seen.push({ method: req.method!, url: req.url!, auth: req.headers.authorization, apikey: req.headers.apikey as string, body: b }); const r = reply(req, b); res.writeHead(r.status ?? 200, { "content-type": "application/json" }).end(r.bytes ?? JSON.stringify(r.json ?? {})); }); });
let url = "";
beforeAll(() => new Promise<void>((r) => server.listen(0, "127.0.0.1", () => { url = `http://127.0.0.1:${(server.address() as { port: number }).port}`; r(); })));
afterAll(() => { server.close(); });
beforeEach(() => { seen.length = 0; });
const auth = () => supabaseAuth({ url, publicKey: "pub", secretKey: "sec" });

it("supabase auth: sign-in, confirmation-required sign-up and taken email", async () => {
  reply = () => ({ json: { access_token: "a", refresh_token: "r", user: { id: "u", email: "e" } } });
  expect(await auth().signIn("e", "p")).toEqual({ access: "a", refresh: "r" });
  expect(seen[0]).toMatchObject({ url: "/auth/v1/token?grant_type=password", apikey: "pub" });
  reply = () => ({ json: { id: "u", email: "e" } });
  expect(await auth().signUp("e", "p")).toEqual({ session: null });
  reply = () => ({ status: 422, json: { error_code: "user_already_exists" } });
  await expect(auth().signUp("e", "p")).rejects.toBeInstanceOf(EmailTaken);
  reply = () => ({ status: 400 }); expect(await auth().signIn("e", "p")).toBeNull();
});
it("supabase auth: refreshes an expired session and uses the secret key only for deletion", async () => {
  reply = (r) => (r.url!.endsWith("/user") ? { status: 401 } : { json: { access_token: "a2", refresh_token: "r2", user: { id: "u", email: "e" } } });
  expect(await auth().resolve({ access: "a", refresh: "r" })).toEqual({ user: { id: "u", email: "e" }, rotated: { access: "a2", refresh: "r2" } });
  expect(await auth().resolve({ access: "a" })).toBeNull();
  expect(await auth().deleteUser({ id: "u", email: "e" }, "p")).toBe(true);
  expect(seen.filter((s) => s.apikey === "sec").map((s) => `${s.method} ${s.url}`)).toEqual(["DELETE /auth/v1/admin/users/u"]);
});
it("supabase storage: private paths, missing files and bad keys", async () => {
  const s = supabaseStorage({ url, secretKey: "sec", bucket: "b" }), key = "00000000-0000-4000-8000-000000000000.pdf";
  reply = () => ({ bytes: Buffer.from("pdf") });
  await s.put(key, Buffer.from("pdf")); expect(Buffer.from((await s.get(key))!).toString()).toBe("pdf");
  expect(seen.map((x) => `${x.method} ${x.url}`)).toEqual([`POST /storage/v1/object/b/${key}`, `GET /storage/v1/object/authenticated/b/${key}`]);
  reply = () => ({ status: 404 }); expect(await s.get(key)).toBeNull();
  await expect(s.put("../x", Buffer.alloc(0))).rejects.toThrow("invalid storage key");
});
it("env: names the missing variables without printing values", () => {
  const base = { APP_ENV: "production", APP_URL: "http://x.example", TOKEN_HASH_SECRET: "s".repeat(32) };
  expect(() => parseEnv(base)).toThrow(/SUPABASE_URL.*APP_URL/); expect(() => parseEnv(base)).not.toThrow(/ssss/);
  expect(() => parseEnv({ ...base, APP_ENV: "local", QUEUE_DRIVER: "bullmq" })).toThrow(/REDIS_URL/);
  expect(() => parseEnv({ ...base, APP_ENV: "staging", SCAN_FIXTURE_MAP: "{}" })).toThrow(/SCAN_FIXTURE_MAP/);
});
it("env: a hosted site without a worker still has to clean up", () => {
  const base = { APP_ENV: "production", APP_URL: "https://x.example", TOKEN_HASH_SECRET: "s".repeat(32), SUPABASE_URL: "u", SUPABASE_PUBLISHABLE_KEY: "p", SUPABASE_SECRET_KEY: "k", TRUSTED_IP_HEADER: "x-real-ip", DATABASE_CA_CERT: "c" };
  expect(parseEnv(base).WORKER_ENABLED).toBe(true); expect(() => parseEnv({ ...base, WORKER_ENABLED: "false" })).toThrow(/CRON_SECRET/); expect(() => parseEnv({ ...base, DATABASE_CA_CERT: "" })).toThrow(/DATABASE_CA_CERT/);
});
it("logs redact personal data and tokens", () => { expect(redact({ email: "a", accessToken: "b", jobId: "c" })).toEqual({ email: "[redacted]", accessToken: "[redacted]", jobId: "c" }); });
it("signed file links expire and cannot be moved to another file", () => {
  const q = new URL(signFile("a", 0), "http://x").searchParams, exp = q.get("exp"), sig = q.get("sig");
  expect(verifyFile("a", exp, sig, 1000)).toBe(true); expect(verifyFile("b", exp, sig, 1000)).toBe(false); expect(verifyFile("a", exp, sig, 301_000)).toBe(false); expect(verifyFile("a", "9999999999", sig, 1000)).toBe(false);
});
