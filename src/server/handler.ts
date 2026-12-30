import { randomUUID } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { z, type ZodType } from "zod";
import { authProvider, clearSession, readSession, type SessionUser, writeSession } from "@/lib/auth";
import { asService, asUser, type Tx } from "@/lib/db";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { hashToken, ipKey, payloadHash } from "@/lib/security/tokens";
import { ApiError, fromZod } from "./errors";
import { isOwner, OWNER } from "./owner";

const MAX_BODY = 256 * 1024;
type Auth = "none" | "optional" | "user" | "staff" | "admin";
export interface Ctx<B> {
  req: NextRequest; params: Record<string, string>; body: B; requestId: string;
  user: SessionUser | null; userId: string; ip: string;
  /** The main website's admin, confirmed by that website. `userId` is then OWNER and must never be used as a user id. */
  owner: boolean;
  /** Hash of the anonymous report token sent by the browser, if any. */
  anonHash: string | null;
  idempotency: { scope: string; key: string; hash: string };
}
interface Options<B> { auth: Auth; body?: ZodType<B>; idempotent?: boolean; params?: string[]; /** Also accept the main website's admin on a route that is open to others. */ owner?: boolean; limit?: { name: string; max: number; window: number } }
type Handler<B> = (ctx: Ctx<B>) => Promise<unknown>;

export class Reply { constructor(readonly data: unknown, readonly status = 200) {} }
export const created = (data: unknown) => new Reply(data, 201);
export const accepted = (data: unknown) => new Reply(data, 202);

export async function consume(tx: Tx, bucket: string, max: number, window: number, cost = 1) {
  const r = await tx.one<{ allowed: boolean; reset_at: string }>("select * from public.rate_limit_hit($1,$2,$3,$4)", [bucket, window, max, cost]);
  if (!r?.allowed) throw new ApiError("RATE_LIMITED", undefined, r?.reset_at);
}

function clientIp(req: NextRequest) {
  const h = env().TRUSTED_IP_HEADER;
  // Without a trusted proxy header every caller shares one bucket, which fails safe.
  return (h && req.headers.get(h)?.split(",")[0]?.trim()) || "direct";
}
function checkOrigin(req: NextRequest, hasCookie: boolean) {
  const origin = req.headers.get("origin");
  if (origin ? origin !== env().APP_URL : hasCookie || req.headers.get("sec-fetch-site") === "cross-site") throw new ApiError("BAD_ORIGIN");
}
async function readBody(req: NextRequest): Promise<unknown> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) throw new ApiError("PAYLOAD_TOO_LARGE");
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new ApiError("VALIDATION", { _: "content_type" });
  const chunks: Uint8Array[] = []; let size = 0;
  if (req.body) for await (const c of req.body as unknown as AsyncIterable<Uint8Array>) {
    size += c.length;
    if (size > MAX_BODY) throw new ApiError("PAYLOAD_TOO_LARGE");
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (/\\u0000/i.test(raw)) throw new ApiError("VALIDATION", { _: "null_character" }); // PostgreSQL text cannot hold it
  try { return JSON.parse(raw); } catch { throw new ApiError("VALIDATION", { _: "json" }); }
}

export function route<B = undefined>(opts: Options<B>, fn: Handler<B>) {
  return async (req: NextRequest, seg: { params: Promise<Record<string, string>> }) => {
    const requestId = randomUUID(), started = Date.now();
    let status = 500, res: Response;
    try {
      const params = (await seg.params) ?? {}; // Next passes undefined for routes without segments
      for (const p of opts.params ?? ["id"]) if (p in params && p === "id" && !z.uuid().safeParse(params[p]).success) throw new ApiError("NOT_FOUND");
      const session = readSession(req);
      if (req.method !== "GET") checkOrigin(req, session !== null);
      let user: SessionUser | null = null, refreshed: Awaited<ReturnType<ReturnType<typeof authProvider>["resolve"]>> = null;
      if (opts.auth !== "none" && session) { refreshed = await authProvider().resolve(session); user = refreshed?.user ?? null; }
      const staff = opts.auth === "staff" || opts.auth === "admin", bearer = staff || opts.owner ? /^Bearer (\S+)$/.exec(req.headers.get("authorization") ?? "")?.[1] : undefined;
      let owner = false;
      if (bearer) {
        // Counted before the main site is asked, so this cannot be used to guess tokens or to flood it.
        const from = ipKey(clientIp(req)); await asService((tx) => consume(tx, `owner:${from}`, 1200, 3600));
        owner = await isOwner(bearer); if (!owner) throw new ApiError("UNAUTHENTICATED");
      }
      if (!user && !owner && opts.auth !== "none" && opts.auth !== "optional") throw new ApiError("UNAUTHENTICATED");
      if (staff && !owner) {
        const r = await asUser(user!.id, (tx) => tx.one<{ role: string | null }>("select public.staff_role() as role"));
        if (!r?.role || (opts.auth === "admin" && r.role !== "admin")) throw new ApiError("FORBIDDEN");
      }
      const ip = ipKey(clientIp(req));
      if (opts.limit) { const l = opts.limit; await asService((tx) => consume(tx, `${l.name}:${ip}`, l.max, l.window)); }
      if (user && req.method !== "GET") { const id = user.id; await asService((tx) => consume(tx, `write:${id}`, 600, 3600)); }
      let body = undefined as B;
      if (opts.body) { const p = opts.body.safeParse(await readBody(req)); if (!p.success) throw fromZod(p.error); body = p.data; }
      const token = req.headers.get("x-report-token");
      const key = req.headers.get("idempotency-key") ?? "";
      if (opts.idempotent && !z.uuid().safeParse(key).success) throw new ApiError("VALIDATION", { "idempotency-key": "uuid" });
      const out = await fn({
        req, params, body, requestId, user, userId: owner ? OWNER : user?.id ?? "", owner, ip,
        anonHash: token && /^[\w-]{40,64}$/.test(token) ? hashToken(token) : null,
        idempotency: { scope: user ? `user:${user.id}` : `ip:${ip}`, key, hash: payloadHash([req.nextUrl.pathname, body]) },
      });
      if (out instanceof Response) res = out;
      else {
        const r = out instanceof Reply ? out : new Reply(out ?? null);
        const json = NextResponse.json({ data: r.data, requestId }, { status: r.status });
        if (refreshed?.rotated) writeSession(json, refreshed.rotated);
        if (opts.auth !== "none" && session && !user) clearSession(json);
        res = json;
      }
      status = res.status;
    } catch (e) {
      const pgCode = (e as { code?: string }).code;
      const err = e instanceof ApiError ? e
        : pgCode === "42501" ? new ApiError("FORBIDDEN")
        : pgCode === "ECONNREFUSED" ? new ApiError("UNAVAILABLE") : new ApiError("INTERNAL");
      if (err.code === "INTERNAL" || err.code === "UNAVAILABLE") log.error("api.failed", e, { requestId });
      status = err.status;
      res = NextResponse.json({ error: { code: err.code, message: err.code, fieldErrors: err.fieldErrors, retryAt: err.retryAt }, requestId }, { status });
      if (err.retryAt) res.headers.set("retry-after", String(Math.max(1, Math.ceil((Date.parse(err.retryAt) - Date.now()) / 1000))));
    }
    if (!res.headers.has("cache-control")) res.headers.set("cache-control", "no-store");
    res.headers.set("x-request-id", requestId);
    const path = req.nextUrl.pathname.replace(/\/shared\/[^/]+/, "/shared/:token").replace(/[0-9a-f-]{36}/g, ":id");
    log.info("api.request", { requestId, method: req.method, path, status, ms: Date.now() - started });
    return res;
  };
}

/** Runs `create` once per idempotency key. A retry gets the stored result; the same key with another payload is rejected. */
export async function once<T>(tx: Tx, idem: Ctx<unknown>["idempotency"], create: () => Promise<T>): Promise<T> {
  const fresh = await tx.one("insert into public.idempotency_keys (scope, key, payload_hash) values ($1,$2,$3) on conflict do nothing returning key", [idem.scope, idem.key, idem.hash]);
  if (!fresh) {
    const row = await tx.one<{ payload_hash: string; resource_json: T }>("select payload_hash, resource_json from public.idempotency_keys where scope=$1 and key=$2", [idem.scope, idem.key]);
    if (row?.payload_hash !== idem.hash) throw new ApiError("IDEMPOTENCY_MISMATCH");
    return row.resource_json;
  }
  const out = await create();
  await tx.query("update public.idempotency_keys set resource_json=$3 where scope=$1 and key=$2", [idem.scope, idem.key, JSON.stringify(out)]);
  return out;
}
