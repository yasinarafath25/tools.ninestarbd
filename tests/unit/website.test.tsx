import { LOCALES, type Metric, type SiteScan } from "@contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildDoc } from "@/features/docs";
import { findingArt, findingTitle } from "@/features/website-audit/doc";
import { findingsFor, WEB_LIMITATIONS, WEB_RULES } from "@/features/website-audit/rules";
import { messagesFor, tree } from "@/i18n/messages";
import { isTri, type Tree } from "@/i18n/messages/types";
import { makeKit } from "@/lib/report/kit";
import type { ReportView as Data } from "@/lib/report/types";
import { ReportView } from "@/lib/report/view";
import { defaultEgress, type Egress } from "@worker/scan/egress";
import { readHtml } from "@worker/scan/html";
import { type LabProvider, pageSpeed } from "@worker/scan/pagespeed";
import { scanSite } from "@worker/scan/scan";
import { fixtureHost, startFixtures } from "../fixtures/sites";

let fx: Awaited<ReturnType<typeof startFixtures>>, egress: Egress;
beforeAll(async () => { fx = await startFixtures(); process.env.SCAN_FIXTURE_MAP = fx.map; egress = defaultEgress(); });
afterAll(() => fx.stop());
const good: LabProvider = async () => ({ ok: true, lab: { provider: "lighthouse", version: "t", blockedRequests: 0, scores: { performance: 0.915, accessibility: 1, "best-practices": 1, seo: null }, audits: { "largest-contentful-paint": 1234.5, "cumulative-layout-shift": 0.0512, "total-blocking-time": 0 } } });
const scan = (site: string, o: { lab?: LabProvider; deadlineMs?: number; signal?: AbortSignal } = {}) => scanSite(new URL(`http://${fixtureHost(site)}/`), { egress, lab: good, signal: new AbortController().signal, ...o });
const m = (s: SiteScan, k: string) => s.metrics.find((x) => x.key === k)!;
const code = (p: Promise<unknown>) => p.then(() => "resolved", (e) => e.code);

const metric = (key: string, value: Metric["value"], evidence: Metric["evidence"] = {}): Metric => ({ key, value, unit: "count", sourceType: "measured", evidence, measuredAt: "2026-01-01T00:00:00.000Z", unavailableReason: value === null ? "timeout" : null });
describe("scan (W02, W03, W05, W06)", () => {
  it("measures a healthy page with evidence and labels fixture data as demo", async () => {
    const s = await scan("good");
    expect(m(s, "page.title")).toMatchObject({ value: "Riverside Bakery: fresh bread every day", sourceType: "demo" });
    expect(m(s, "links.checked").value).toBe(2); expect(m(s, "links.broken").value).toBe(0); expect(m(s, "sec.csp").evidence.header).toContain("default-src");
    expect(m(s, "lab.performance").value).toBe(92); expect(m(s, "lab.seo")).toMatchObject({ value: null, unavailableReason: "not_reported" });
    for (const x of s.metrics) expect((x.value === null) === (x.unavailableReason !== null)).toBe(true);
  });
  it("finds every problem on a poor page", async () => {
    const s = await scan("poor");
    expect(m(s, "links.broken")).toMatchObject({ value: 2 }); expect(m(s, "links.checked").evidence.restricted).toBe(1);
    expect(findingsFor(s.metrics).map((f) => f.key)).toEqual(expect.arrayContaining(["no_https", "title_missing", "description_missing", "h1_missing", "alt_missing", "lang_missing", "viewport_missing", "broken_links", "csp"]));
  });
  it("keeps the report when Lighthouse fails, with reasons in place of scores", async () => {
    const s = await scan("good", { lab: async () => ({ ok: false, reason: "provider_failed" }) });
    expect(s.metrics.filter((x) => x.key.startsWith("lab.")).every((x) => x.value === null && x.unavailableReason === "provider_failed")).toBe(true);
    expect(s.coverage.measured).toBe(s.coverage.total - 7); expect(findingsFor(s.metrics).some((f) => f.metricKey.startsWith("lab."))).toBe(false);
  });
  it("respects robots.txt without opening the page, also after a redirect", async () => {
    const before = fx.hits.length; expect(await code(scan("norobots"))).toBe("ROBOTS_DISALLOWED"); expect(fx.hits.slice(before)).toEqual([`GET ${fixtureHost("norobots")}/robots.txt`]);
  });
  it("reports restricted, broken and non-HTML pages without inventing content metrics", async () => {
    for (const [site, reason, status] of [["denied", "access_restricted", 403], ["down", "http_error", 503], ["pdf", "not_html", 200]] as const) { const s = await scan(site); expect(m(s, "http.status").value).toBe(status); expect(m(s, "page.title").unavailableReason).toBe(reason); expect(m(s, "lab.performance").unavailableReason).toBe(reason); }
  });
  it("fails clearly on unsafe redirects and loops, and ends at its deadline or on cancel", async () => {
    expect(await code(scan("inward"))).toBe("UNSAFE_REDIRECT"); expect(await code(scan("metadata"))).toBe("UNSAFE_REDIRECT"); expect(await code(scan("loop"))).toBe("TOO_MANY_REDIRECTS");
    expect(await code(scan("slow", { deadlineMs: 300 }))).toBe("TIMEOUT");
    const c = new AbortController(); setTimeout(() => c.abort(new Error("canceled")), 100); await expect(scan("slow", { signal: c.signal })).rejects.toThrow("canceled");
  });
});
it("PageSpeed adapter reports provenance, quota and failure", async () => {
  const run = (r: Response) => pageSpeed("k", async () => r)(new URL("https://x.com"), { egress, signal: new AbortController().signal, timeoutMs: 1000 });
  expect(await run(new Response("", { status: 429 }))).toEqual({ ok: false, reason: "provider_quota" }); expect(await run(new Response("", { status: 500 }))).toEqual({ ok: false, reason: "provider_failed" });
  expect(await run(Response.json({ lighthouseResult: { lighthouseVersion: "13", categories: { performance: { score: 0.5 } }, audits: {} } }))).toMatchObject({ ok: true, lab: { provider: "pagespeed", scores: { performance: 0.5 } } });
});
describe("rules (W04)", () => {
  const sev = (key: string, v: Metric["value"], e = {}) => findingsFor([metric(key, v, e)]).map((f) => f.severity)[0];
  it("applies thresholds exactly at their boundaries", () => {
    expect([49, 50, 89, 90].map((v) => sev("lab.performance", v))).toEqual(["high", "medium", "medium", undefined]);
    expect([2500, 2501, 4000, 4001].map((v) => sev("lab.lcp", v))).toEqual([undefined, "medium", "medium", "high"]);
    expect([0.1, 0.11, 0.25, 0.26].map((v) => sev("lab.cls", v))).toEqual([undefined, "medium", "medium", "high"]);
    expect([13, 14].map((v) => sev("tls.days", v))).toEqual(["high", undefined]); expect([2, 3].map((v) => sev("links.broken", v))).toEqual(["medium", "high"]);
    expect([9, 10, 65, 66].map((length) => sev("page.title", "x", { length }))).toEqual(["low", undefined, undefined, "low"]);
  });
  it("is deterministic, ordered by severity and silent on unavailable metrics", async () => {
    const s = await scan("poor"), a = findingsFor(s.metrics); expect(findingsFor(s.metrics)).toEqual(a);
    const o = ["critical", "high", "medium", "low", "info"]; expect(a.map((f) => o.indexOf(f.severity))).toEqual(a.map((f) => o.indexOf(f.severity)).sort((x, y) => x - y));
    expect(findingsFor(WEB_RULES.map((r) => metric(r.metric, null)))).toEqual([]);
  });
});
describe("report document", () => {
  const view = (s: SiteScan): Data => ({ id: "x", kind: "website", title: "t", status: "partial", sourceType: "demo", schemaVersion: 1, engineVersion: "e", createdAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-01-02T00:00:00.000Z", previousReportId: null, input: {}, result: { ...s, findings: findingsFor(s.metrics), limitations: [...WEB_LIMITATIONS], cached: false, rulesVersion: "r" } });
  it.each(LOCALES)("renders completely in %s and escapes hostile page text", async (l) => {
    const s = await scan("hostile", { lab: async () => ({ ok: false, reason: "timeout" }) });
    const html = renderToStaticMarkup(<ReportView doc={buildDoc(makeKit(l, messagesFor(l)), view(s))} />);
    expect(html).toContain("&lt;script&gt;alert(1)"); expect(html).not.toMatch(/<script|<img|onerror=[^&]*>/); expect(html).toContain("{t} &lt;b&gt;");
  });
  it.each(LOCALES)("has text for every rule in %s", (l) => { const k = makeKit(l, messagesFor(l)); for (const r of WEB_RULES) for (const x of ["title", "why", "action"]) expect(k.t(`findings.${r.key}.${x}`, { status: 1, days: 1, length: 1, count: 2, checked: 3, time: "1 s", score: 1, value: 1 })).toBeTruthy(); });
  it("has three non-empty translations everywhere, in the right script", () => {
    const walk = (t: Tree, p = ""): void => { for (const [k, v] of Object.entries(t)) if (isTri(v)) { expect(v, p + k).toHaveLength(3); expect(v.every(Boolean), p + k).toBe(true); expect(/[\u0980-\u09ff]/.test(v[2]) || /[\u0600-\u06ff]/.test(v[1]), p + k).toBe(false); } else walk(v as Tree, `${p}${k}.`); };
    walk(tree);
  });
});
it("readHtml ignores svg titles and strips direction overrides", () => {
  const f = readHtml(`<svg><title>icon</title></svg><title>A\u202Eb</title><h1>One <img alt="two"></h1><meta name=robots content="NOINDEX">`);
  expect(f).toMatchObject({ title: "A b", robots: "noindex" }); expect(f.headings[0]!.text).toBe("One two");
});
it("charts never show a value that was not measured", async () => {
  const s = await scan("good", { lab: async () => ({ ok: false, reason: "timeout" }) }), k = makeKit("en", messagesFor("en")), base = { id: "x", kind: "website" as const, title: "t", status: "partial" as const, sourceType: "demo" as const, schemaVersion: 1, engineVersion: "e", createdAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-01-02T00:00:00.000Z", previousReportId: null, input: {} };
  const doc = buildDoc(k, { ...base, result: { ...s, findings: findingsFor(s.metrics), limitations: [], cached: false, rulesVersion: "r" } }), charts = doc.sections.flatMap((x) => x.blocks).flatMap((b) => (b.type === "chart" ? [b.chart] : []));
  const gauges = charts.find((c) => c.type === "gauges")!, meters = charts.find((c) => c.type === "meters")!; if (gauges.type !== "gauges" || meters.type !== "meters") throw new Error("missing charts");
  expect(gauges.items.map((g) => [g.value, g.text, g.level, g.status])).toEqual(Array(4).fill([null, "–", "none", "Ran out of time"])); expect(meters.rows.filter((r) => r.label !== "Server response time").every((r) => r.value === null && r.level === "none")).toBe(true);
  if (doc.hero?.type !== "donut") throw new Error("missing hero"); expect(doc.hero.slices.reduce((n, x) => n + x.value, 0)).toBe(findingsFor(s.metrics).length);
});
describe("finding pictures", () => {
  const one = (key: string, value: Metric["value"], evidence = {}) => findingsFor([metric(key, value, evidence)])[0]!;
  it("draws measured values true to scale, in the reader's digits", () => {
    const f = one("lab.lcp", 6541), k = makeKit("bn", messagesFor("bn")), a = findingArt(k, f);
    expect(findingTitle(k, f)).toBe("মূল অংশ দেখা যেতে ৬.৫ সেকেন্ড লেগেছে"); expect(a).toMatchObject({ type: "meter", value: 6541, text: "৬.৫ সেকেন্ড", good: 2500, poor: 4000, level: "poor" });
    if (a.type === "meter") expect(a.max).toBeGreaterThan(a.value);
    expect(findingArt(k, one("lab.performance", 74))).toMatchObject({ type: "ring", value: 74, text: "৭৪", level: "fair" }); expect(findingArt(k, one("page.h1", 0))).toEqual({ type: "scene", scene: "heading", figure: undefined });
  });
  it("shows one dot per checked link", () => {
    const f = findingsFor([metric("links.broken", 3), metric("links.checked", 20)])[0]!; expect(findingArt(makeKit("en", messagesFor("en")), f)).toEqual({ type: "dots", bad: 3, total: 20, text: "3 / 20" });
  });
  it("has its own picture for every rule", () => { const k = makeKit("en", messagesFor("en")); for (const r of WEB_RULES) if (r.key !== "http_error") { const a = findingArt(k, { key: r.key, metricKey: r.metric, severity: "low", params: {}, evidence: [], recommendation: "", sourceType: "measured" }); if (a.type === "scene" && !/^(lab\.|http\.ttfb|links\.)/.test(r.metric)) expect(a.scene, r.key).not.toBe("error"); } });
});
