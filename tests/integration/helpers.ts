import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { authProvider } from "@/lib/auth";

export const ORIGIN = "http://localhost:3000";
type Route = (req: NextRequest, seg: { params: Promise<Record<string, string>> }) => Promise<Response>;
export interface Call { bearer?: string; body?: unknown; cookie?: string; token?: string; key?: string; origin?: string | null; params?: Record<string, string>; path?: string; method?: string }
/** Calls a real route handler with a real request object. Nothing is mocked. */
export async function call<T = Record<string, unknown>>(fn: Route, o: Call = {}) {
  const method = o.method ?? (o.body === undefined ? "GET" : "POST"), h = new Headers();
  if (o.body !== undefined) h.set("content-type", "application/json");
  if (o.origin !== null) h.set("origin", o.origin ?? ORIGIN);
  if (o.cookie) h.set("cookie", o.cookie);
  if (o.bearer !== undefined) h.set("authorization", `Bearer ${o.bearer}`);
  if (o.token) h.set("x-report-token", o.token);
  h.set("idempotency-key", o.key ?? randomUUID());
  const res = await fn(new NextRequest(`${ORIGIN}${o.path ?? "/api/v1/test"}`, { method, headers: h, body: o.body === undefined ? undefined : JSON.stringify(o.body) }), { params: Promise.resolve(o.params as Record<string, string>) });
  const json = res.headers.get("content-type")?.includes("json") ? ((await res.clone().json()) as { data: T; error?: { code: string; fieldErrors?: Record<string, string>; retryAt?: string } }) : { data: undefined as T };
  return { status: res.status, data: json.data, error: "error" in json ? json.error : undefined, res };
}
export async function newUser() {
  const email = `${randomUUID()}@example.test`, password = "correct horse battery";
  const { session } = await authProvider().signUp(email, password);
  const cookie = `nst_at=${session!.access}`;
  const user = (await authProvider().resolve(session!))!.user;
  return { ...user, password, cookie };
}
