import type { Metric, SiteScan } from "@contracts";
import robotsParser from "robots-parser";
import { isFixtureHost } from "@/lib/security/fixtures";
import { checkUrl } from "@/lib/security/url-policy";
import { JobError, TransientError } from "../queue/jobs";
import { type Egress, EgressError } from "./egress";
import { type Fetched, safeFetch, USER_AGENT } from "./fetch";
import { clean, readHtml } from "./html";
import type { LabOutcome, LabProvider } from "./lighthouse";

export const ENGINE_VERSION = "web-1.0.0";
export const PROFILE = "mobile-lab-1";
export const SCAN_DEADLINE_MS = 120_000;
const MAX_LINKS = 20, LINK_CONCURRENCY = 2;
export type Step = "connect" | "page" | "links" | "lab";
type Evidence = Metric["evidence"];
type Unit = Metric["unit"];

/** Collects metrics. A metric is either measured with evidence or unavailable with a reason. */
class Sheet {
  readonly list: Metric[] = [];
  constructor(private source: "measured" | "demo") {}
  ok(key: string, value: string | number | boolean, unit: Unit, evidence: Evidence = {}) { this.list.push({ key, value, unit, sourceType: this.source, evidence, measuredAt: new Date().toISOString(), unavailableReason: null }); }
  no(key: string, unit: Unit, reason: string, evidence: Evidence = {}) { this.list.push({ key, value: null, unit, sourceType: "unavailable", evidence, measuredAt: new Date().toISOString(), unavailableReason: reason }); }
}
const PAGE: [string, Unit][] = [["page.title", "text"], ["page.description", "text"], ["page.canonical", "text"], ["page.indexable", "bool"], ["page.h1", "count"], ["page.heading_skips", "count"], ["page.images", "count"], ["page.images_missing_alt", "count"], ["page.lang", "text"], ["page.viewport", "bool"]];
const header = (h: Fetched["headers"], name: string) => String(h[name] ?? "");
const HEADERS: [string, (h: Fetched["headers"]) => string | undefined][] = [
  ["sec.csp", (h) => header(h, "content-security-policy")], ["sec.nosniff", (h) => (/nosniff/i.test(header(h, "x-content-type-options")) ? "nosniff" : undefined)],
  ["sec.frame", (h) => header(h, "x-frame-options") || /frame-ancestors[^;]*/i.exec(header(h, "content-security-policy"))?.[0]], ["sec.referrer", (h) => header(h, "referrer-policy")], ["sec.permissions", (h) => header(h, "permissions-policy")],
];
const LAB: [string, Unit][] = [["lab.performance", "score"], ["lab.accessibility", "score"], ["lab.best_practices", "score"], ["lab.seo", "score"], ["lab.lcp", "ms"], ["lab.cls", "ratio"], ["lab.tbt", "ms"]];
/** The site cannot be reported on at all with these; anything else still yields a partial report. */
const FATAL = new Set(["HOST_NOT_FOUND", "BLOCKED_ADDRESS", "BLOCKED_HOST", "BLOCKED_PORT", "UNSAFE_REDIRECT", "TOO_MANY_REDIRECTS", "ROBOTS_DISALLOWED", "CONNECTION_REFUSED", "TIMEOUT", "BAD_RESPONSE"]);

type Robots = { isDisallowed(u: string, ua?: string): boolean | undefined };
async function robotsFor(egress: Egress, origin: URL, signal: AbortSignal): Promise<Robots | null> {
  try {
    const r = await safeFetch(egress, new URL("/robots.txt", origin), { signal, maxBody: 500_000, timeoutMs: 8000 });
    return r.status === 200 && !/html/i.test(r.headers["content-type"] ?? "") ? (robotsParser as unknown as (u: string, b: string) => Robots)(new URL("/robots.txt", origin).toString(), r.body) : null;
  } catch { signal.throwIfAborted(); return null; } // no readable robots.txt means no stated restriction; the page request decides
}

export interface ScanOptions { egress: Egress; lab: LabProvider; signal: AbortSignal; onStep?: (s: Step) => void; deadlineMs?: number }
export async function scanSite(start: URL, o: ScanOptions): Promise<SiteScan> {
  const began = Date.now(), deadline = o.deadlineMs ?? SCAN_DEADLINE_MS, left = () => deadline - (Date.now() - began);
  const signal = AbortSignal.any([o.signal, AbortSignal.timeout(deadline)]);
  const sheet = new Sheet(isFixtureHost(start.hostname) ? "demo" : "measured"), step = (s: Step) => o.onStep?.(s);
  const robots = new Map<string, Robots | null>();
  const allowed = (u: URL) => !robots.get(u.origin)?.isDisallowed(u.toString(), USER_AGENT);

  step("connect");
  robots.set(start.origin, await robotsFor(o.egress, start, signal));
  let page: Fetched;
  try {
    // Learn the final origin first, so its robots.txt is read before its content.
    page = await safeFetch(o.egress, start, { signal, allow: allowed });
    if (!robots.has(page.finalUrl.origin)) { robots.set(page.finalUrl.origin, await robotsFor(o.egress, page.finalUrl, signal)); if (!allowed(page.finalUrl)) throw new EgressError("ROBOTS_DISALLOWED"); }
  } catch (e) {
    o.signal.throwIfAborted();
    const code = e instanceof EgressError ? e.code : "TIMEOUT";
    if (code === "TLS_INVALID") return tlsFailure(start, sheet);
    if (FATAL.has(code)) throw new JobError(code);
    throw new TransientError(code);
  }
  const url = page.finalUrl, secure = url.protocol === "https:", h = page.headers;
  sheet.ok("http.status", page.status, "code", { url: url.toString() });
  sheet.ok("http.redirects", page.redirects.length, "count", { chain: page.redirects.map((r) => `${r.status} ${r.url}`) });
  sheet.ok("http.https", secure, "bool", { url: url.toString() });
  sheet.ok("http.ttfb", page.ttfbMs, "ms", { samples: 1 });
  if (secure) {
    try {
      const plain = new URL(url); plain.protocol = "http:";
      const r = await safeFetch(o.egress, plain, { signal, method: "HEAD", timeoutMs: 8000, allow: allowed });
      sheet.ok("http.upgrade", r.finalUrl.protocol === "https:", "bool", { url: r.finalUrl.toString(), status: r.status });
    } catch (e) { o.signal.throwIfAborted(); if (e instanceof EgressError && e.code === "CONNECTION_REFUSED") sheet.ok("http.upgrade", true, "bool", { note: "port 80 closed" }); else sheet.no("http.upgrade", "bool", "not_reachable"); }
    sheet.ok("tls.valid", true, "bool", { protocol: page.tls?.protocol ?? null });
    if (page.tls) sheet.ok("tls.days", Math.floor((Date.parse(page.tls.validTo) - Date.now()) / 86_400_000), "days", { validTo: page.tls.validTo }); else sheet.no("tls.days", "days", "not_reported");
    sheet.ok("sec.hsts", !!h["strict-transport-security"], "bool", { header: clean(h["strict-transport-security"] ?? "") || null });
  } else for (const [k, u] of [["http.upgrade", "bool"], ["tls.valid", "bool"], ["tls.days", "days"], ["sec.hsts", "bool"]] as const) sheet.no(k, u, "not_applicable");
  for (const [k, read] of HEADERS) { const v = read(h); sheet.ok(k, !!v, "bool", { header: v ? clean(v) : null }); }

  step("page");
  const restricted = [401, 403, 407, 429, 451].includes(page.status), isHtml = /html/i.test(h["content-type"] ?? "text/html");
  const blocked = restricted ? "access_restricted" : page.status >= 400 ? "http_error" : !isHtml ? "not_html" : null;
  if (blocked) {
    for (const [k, u] of PAGE) sheet.no(k, u, blocked);
    sheet.no("http.bytes", "bytes", blocked); sheet.no("links.checked", "count", blocked); sheet.no("links.broken", "count", blocked);
    for (const [k, u] of LAB) sheet.no(k, u, blocked);
    return done(start, url, sheet);
  }
  const f = readHtml(page.body), cut: Evidence = page.truncated ? { truncated: true } : {};
  if (page.truncated) sheet.no("http.bytes", "bytes", "size_limit"); else sheet.ok("http.bytes", page.bytes, "bytes");
  sheet.ok("page.title", f.title, "text", { length: f.title.length });
  sheet.ok("page.description", clean(f.description), "text", { length: f.description.length });
  let canonical = f.canonical; try { if (canonical) canonical = new URL(canonical, url).toString(); } catch { /* shown as written */ }
  sheet.ok("page.canonical", clean(canonical, 2000), "text");
  const directives = `${f.robots} ${String(h["x-robots-tag"] ?? "").toLowerCase()}`;
  sheet.ok("page.indexable", !/\b(noindex|none)\b/.test(directives), "bool", { directives: clean(directives) || null });
  const h1 = f.headings.filter((x) => x.level === 1), skips = f.headings.filter((x, i) => i > 0 && x.level > f.headings[i - 1]!.level + 1);
  sheet.ok("page.h1", h1.length, "count", { text: h1.slice(0, 5).map((x) => x.text), ...cut });
  sheet.ok("page.heading_skips", skips.length, "count", { text: skips.slice(0, 5).map((x) => `h${x.level} ${x.text}`), ...cut });
  const noAlt = f.images.filter((i) => !i.hasAlt);
  sheet.ok("page.images", f.images.length, "count", cut);
  sheet.ok("page.images_missing_alt", noAlt.length, "count", { images: noAlt.slice(0, 10).map((i) => i.src), ...cut });
  sheet.ok("page.lang", f.lang, "text"); sheet.ok("page.viewport", f.viewport, "bool");

  step("links");
  // Lab time is reserved first: links stop early rather than starving it.
  const linkBudget = Math.max(0, Math.min(40_000, left() - 60_000));
  const links = await checkLinks(f.links, url, o.egress, signal, allowed, linkBudget);
  o.signal.throwIfAborted();
  if (links.total > 0 && links.checked === 0) { sheet.no("links.checked", "count", "timeout"); sheet.no("links.broken", "count", "timeout"); }
  else {
    sheet.ok("links.checked", links.checked, "count", { found: links.found, limit: MAX_LINKS, restricted: links.restricted, unverified: links.unverified });
    sheet.ok("links.broken", links.broken.length, "count", { links: links.broken });
  }
  step("lab");
  const budget = Math.min(80_000, left() - 5000);
  const lab: LabOutcome = budget < 15_000 ? { ok: false, reason: "timeout" } : await o.lab(url, { egress: o.egress, signal, timeoutMs: budget });
  o.signal.throwIfAborted();
  if (!lab.ok) for (const [k, u] of LAB) sheet.no(k, u, lab.reason);
  else {
    const { scores, audits, provider, version } = lab.lab, ev = { provider, version, samples: 1 };
    for (const [k, id] of [["lab.performance", "performance"], ["lab.accessibility", "accessibility"], ["lab.best_practices", "best-practices"], ["lab.seo", "seo"]] as const) { const s = scores[id]; if (typeof s === "number") sheet.ok(k, Math.round(s * 100), "score", ev); else sheet.no(k, "score", "not_reported"); }
    for (const [k, id, unit] of [["lab.lcp", "largest-contentful-paint", "ms"], ["lab.cls", "cumulative-layout-shift", "ratio"], ["lab.tbt", "total-blocking-time", "ms"]] as const) { const v = audits[id]; if (typeof v === "number") sheet.ok(k, unit === "ms" ? Math.round(v) : Math.round(v * 1000) / 1000, unit, ev); else sheet.no(k, unit, "not_reported"); }
  }
  return done(start, url, sheet);
}
function done(start: URL, final: URL | null, sheet: Sheet): SiteScan {
  const applicable = sheet.list.filter((m) => m.unavailableReason !== "not_applicable");
  return { url: start.toString(), finalUrl: final?.toString() ?? null, engineVersion: ENGINE_VERSION, profile: PROFILE, measuredAt: new Date().toISOString(), metrics: sheet.list, coverage: { measured: applicable.filter((m) => m.value !== null).length, total: applicable.length } };
}
/** An invalid certificate is itself the finding. The page behind it is not read. */
function tlsFailure(start: URL, sheet: Sheet): SiteScan {
  sheet.ok("tls.valid", false, "bool", { url: start.toString() });
  for (const [k, u] of [["http.status", "code"], ["http.redirects", "count"], ["http.https", "bool"], ["http.upgrade", "bool"], ["http.ttfb", "ms"], ["http.bytes", "bytes"], ["tls.days", "days"], ["sec.hsts", "bool"], ...HEADERS.map(([k]) => [k, "bool"] as [string, Unit]), ...PAGE, ["links.checked", "count"], ["links.broken", "count"], ...LAB] as [string, Unit][]) sheet.no(k, u, "tls_invalid");
  return done(start, null, sheet);
}

async function checkLinks(hrefs: string[], base: URL, egress: Egress, signal: AbortSignal, allowed: (u: URL) => boolean, budgetMs: number) {
  const seen = new Map<string, URL>();
  for (const h of hrefs) {
    let u: URL; try { u = new URL(h, base); } catch { continue; }
    // Cloudflare swaps these placeholders for real addresses in the browser; opened directly they answer 404.
    if (u.origin !== base.origin || u.username || u.pathname.startsWith("/cdn-cgi/")) continue;
    const c = checkUrl(u.toString(), (x) => egress.allowHost(x)); // drops the fragment
    if (c.ok && c.url.toString() !== base.toString() && allowed(c.url)) seen.set(c.url.toString(), c.url);
  }
  const queue = [...seen.values()].slice(0, MAX_LINKS), total = queue.length, until = Date.now() + budgetMs, broken: string[] = [];
  let checked = 0, restricted = 0, unverified = 0;
  const probe = async (u: URL) => {
    const ask = async (method: "HEAD" | "GET") => (await safeFetch(egress, u, { signal, method, maxBody: 0, timeoutMs: 6000, allow: allowed })).status;
    try {
      let s = await ask("HEAD");
      if (s >= 400) s = await ask("GET"); // some servers answer HEAD wrongly
      checked++;
      if ([401, 403, 407, 429, 451].includes(s)) restricted++; else if (s >= 400) broken.push(`${s} ${u}`);
    } catch { signal.throwIfAborted(); checked++; unverified++; } // a network problem on our side is not proof of a broken link
  };
  await Promise.all(Array.from({ length: LINK_CONCURRENCY }, async () => { while (queue.length && Date.now() < until && !signal.aborted) await probe(queue.shift()!).catch(() => undefined); }));
  return { found: seen.size, total, checked, restricted, unverified, broken: broken.sort() };
}
