import type { ComparisonRow, CompetitorSite, Finding, Metric } from "@contracts";
import { findingsFor } from "../website-audit/rules";

export const COMPARE_VERSION = "compare-1.0.0";
/**
 * Only metrics where one direction is plainly better, always measured the same way.
 * The margin is the ordinary run-to-run variation of a single lab sample: closer values count as equal.
 */
export const COMPARED: [key: string, direction: "higher" | "lower", margin?: number][] = [
  ["lab.performance", "higher", 5], ["lab.accessibility", "higher"], ["lab.best_practices", "higher"], ["lab.seo", "higher"], ["lab.lcp", "lower", 300], ["lab.cls", "lower", 0.02], ["lab.tbt", "lower", 100], ["http.ttfb", "lower", 150],
  ["http.https", "higher"], ["http.upgrade", "higher"], ["page.viewport", "higher"], ["page.images_missing_alt", "lower"], ["links.broken", "lower"],
  ["sec.hsts", "higher"], ["sec.csp", "higher"], ["sec.frame", "higher"], ["sec.nosniff", "higher"], ["sec.referrer", "higher"], ["sec.permissions", "higher"],
];
export function compareSites(sites: CompetitorSite[]): ComparisonRow[] {
  const ref = sites.find((s) => s.scan)?.scan;
  return COMPARED.flatMap(([metricKey, direction, margin = 0]): ComparisonRow[] => {
    // A different engine or profile would not be a fair comparison, so such values count as not measured.
    const found = sites.map((s): Metric | undefined => (s.scan && ref && s.scan.engineVersion === ref.engineVersion && s.scan.profile === ref.profile ? s.scan.metrics.find((m) => m.key === metricKey) : undefined));
    const unit = found.find(Boolean)?.unit; if (!unit) return [];
    const values = found.map((m) => (m && m.unit === unit && typeof m.value !== "string" ? m.value : null)), known = values.filter((v) => v !== null).map(Number);
    const top = direction === "higher" ? Math.max(...known) : Math.min(...known), near = (v: number) => Math.abs(v - top) <= margin, differ = known.length >= 2 && known.some((v) => !near(v));
    return [{ metricKey, unit, direction, values, best: differ ? values.flatMap((v, i) => (v !== null && near(Number(v)) ? [i] : [])) : [] }];
  });
}
/** Actions for the primary site, limited to checks where another site did measurably better. */
export function gapsFor(sites: CompetitorSite[], rows: ComparisonRow[]): Finding[] {
  const behind = new Set(rows.filter((r) => r.values[0] !== null && r.best.length && !r.best.includes(0)).map((r) => r.metricKey));
  return sites[0]?.scan ? findingsFor(sites[0].scan.metrics).filter((f) => behind.has(f.metricKey)) : [];
}
export const COMPETITOR_LIMITATIONS = ["same_checks", "no_market_data", "single_page", "lab_not_field", "one_sample"] as const;
