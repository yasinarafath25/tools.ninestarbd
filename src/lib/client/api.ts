"use client";
export class ApiFailure extends Error {
  constructor(readonly code: string, readonly fieldErrors: Record<string, string> = {}, readonly retryAt?: string) { super(code); }
}
const PREFIX = "nst.token.";
/** Anonymous access tokens stay in this browser and are only ever sent as a header. */
export function rememberToken(id: string, token?: string | null) {
  if (token) localStorage.setItem(PREFIX + id, JSON.stringify({ token, until: Date.now() + 86_400_000 }));
}
export function tokenFor(id: string): string | undefined {
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith(PREFIX)) continue;
    try { if (JSON.parse(localStorage.getItem(k)!).until < Date.now()) localStorage.removeItem(k); } catch { localStorage.removeItem(k); }
  }
  const raw = localStorage.getItem(PREFIX + id);
  return raw ? JSON.parse(raw).token : undefined;
}
export const forgetToken = (id: string) => localStorage.removeItem(PREFIX + id);

export async function api<T>(path: string, opts: { method?: string; body?: unknown; token?: string; key?: string; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method: opts.method ?? (opts.body === undefined ? "GET" : "POST"), signal: opts.signal, credentials: "same-origin",
      headers: { ...(opts.body === undefined ? {} : { "content-type": "application/json" }), ...(opts.token ? { "x-report-token": opts.token } : {}), ...(opts.key ? { "idempotency-key": opts.key } : {}) },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch (e) { if ((e as Error).name === "AbortError") throw e; throw new ApiFailure("NETWORK"); }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw new ApiFailure(json?.error?.code ?? "INTERNAL", json?.error?.fieldErrors, json?.error?.retryAt);
  return json.data as T;
}
