import type { Finding, Metric, Severity } from "@contracts";

export const WEB_RULES_VERSION = "web-rules-1.0.0";
type Hit = [severity: Severity, params?: Record<string, string | number>, evidence?: string[]] | null;
type Get = (key: string) => Metric | undefined;
interface Rule { key: string; metric: string; test: (m: Metric, get: Get) => Hit }
const n = (m: Metric) => m.value as number;
const list = (m: Metric, k: string) => (Array.isArray(m.evidence[k]) ? (m.evidence[k] as string[]) : []);
const missing = (key: string, metric: string, severity: Severity): Rule => ({ key, metric, test: (m) => (m.value === false || m.value === "" ? [severity] : null) });
/** Each rule reads one measured metric. Unavailable metrics never produce a finding. */
export const WEB_RULES: Rule[] = [
  { key: "tls_invalid", metric: "tls.valid", test: (m) => (m.value === false ? ["critical"] : null) },
  { key: "http_error", metric: "http.status", test: (m) => (n(m) >= 400 ? ["critical", { status: n(m) }, [String(m.evidence.url)]] : null) },
  { key: "no_https", metric: "http.https", test: (m) => (m.value === false ? ["critical", {}, [String(m.evidence.url)]] : null) },
  { key: "no_upgrade", metric: "http.upgrade", test: (m) => (m.value === false ? ["high", {}, [String(m.evidence.url)]] : null) },
  { key: "tls_expiring", metric: "tls.days", test: (m) => (n(m) < 14 ? ["high", { days: n(m) }, [String(m.evidence.validTo)]] : null) },
  { key: "noindex", metric: "page.indexable", test: (m) => (m.value === false ? ["high", {}, [String(m.evidence.directives)]] : null) },
  missing("title_missing", "page.title", "high"),
  { key: "title_length", metric: "page.title", test: (m) => { const l = Number(m.evidence.length); return l > 0 && (l < 10 || l > 65) ? ["low", { length: l }, [String(m.value)]] : null; } },
  missing("description_missing", "page.description", "medium"),
  { key: "description_length", metric: "page.description", test: (m) => { const l = Number(m.evidence.length); return l > 0 && (l < 50 || l > 170) ? ["low", { length: l }] : null; } },
  missing("canonical_missing", "page.canonical", "low"),
  { key: "h1_missing", metric: "page.h1", test: (m) => (n(m) === 0 ? ["medium"] : null) },
  { key: "h1_multiple", metric: "page.h1", test: (m) => (n(m) > 1 ? ["low", { count: n(m) }, list(m, "text")] : null) },
  { key: "heading_skips", metric: "page.heading_skips", test: (m) => (n(m) > 0 ? ["low", { count: n(m) }, list(m, "text")] : null) },
  { key: "alt_missing", metric: "page.images_missing_alt", test: (m) => (n(m) > 0 ? ["medium", { count: n(m) }, list(m, "images").filter(Boolean)] : null) },
  missing("lang_missing", "page.lang", "medium"),
  missing("viewport_missing", "page.viewport", "high"),
  { key: "broken_links", metric: "links.broken", test: (m, get) => (n(m) > 0 ? [n(m) >= 3 ? "high" : "medium", { count: n(m), checked: Number(get("links.checked")?.value ?? 0) }, list(m, "links")] : null) },
  { key: "slow_server", metric: "http.ttfb", test: (m) => (n(m) > 1800 ? ["high", { ms: n(m) }] : n(m) > 800 ? ["medium", { ms: n(m) }] : null) },
  { key: "redirects", metric: "http.redirects", test: (m) => (n(m) > 2 ? ["low", { count: n(m) }, list(m, "chain")] : null) },
  { key: "performance", metric: "lab.performance", test: (m) => (n(m) < 50 ? ["high", { score: n(m) }] : n(m) < 90 ? ["medium", { score: n(m) }] : null) },
  { key: "lcp", metric: "lab.lcp", test: (m) => (n(m) > 4000 ? ["high", { ms: n(m) }] : n(m) > 2500 ? ["medium", { ms: n(m) }] : null) },
  { key: "cls", metric: "lab.cls", test: (m) => (n(m) > 0.25 ? ["high", { value: n(m) }] : n(m) > 0.1 ? ["medium", { value: n(m) }] : null) },
  { key: "tbt", metric: "lab.tbt", test: (m) => (n(m) > 600 ? ["high", { ms: n(m) }] : n(m) > 200 ? ["medium", { ms: n(m) }] : null) },
  { key: "accessibility", metric: "lab.accessibility", test: (m) => (n(m) < 70 ? ["high", { score: n(m) }] : n(m) < 90 ? ["medium", { score: n(m) }] : null) },
  missing("hsts", "sec.hsts", "medium"), missing("csp", "sec.csp", "medium"), missing("frame", "sec.frame", "medium"),
  missing("nosniff", "sec.nosniff", "low"), missing("referrer", "sec.referrer", "low"), missing("permissions", "sec.permissions", "info"),
];
const ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];
export function findingsFor(metrics: Metric[]): Finding[] {
  const get: Get = (k) => metrics.find((m) => m.key === k);
  return WEB_RULES.flatMap((r): Finding[] => {
    const m = get(r.metric); if (!m || m.value === null) return [];
    const hit = r.test(m, get); if (!hit) return [];
    return [{ key: r.key, severity: hit[0], metricKey: r.metric, params: hit[1] ?? {}, evidence: (hit[2] ?? []).slice(0, 10), recommendation: `findings.${r.key}.action`, sourceType: m.sourceType }];
  }).sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity)); // stable: rule order within a severity
}
export const WEB_LIMITATIONS = ["single_page", "lab_not_field", "not_pentest", "not_full_a11y", "one_sample"] as const;
