// Scans one real site with the production egress policy. Run only for sites you own or may check:
//   npx tsx scripts/live-smoke.ts https://ninestarbd.com
Object.assign(process.env, { APP_ENV: "local", APP_URL: "http://localhost:3000", TOKEN_HASH_SECRET: "live-smoke-only-not-a-real-secret-000", SCAN_FIXTURE_MAP: "" });
const { scanSite } = await import("../worker/scan/scan"), { defaultEgress } = await import("../worker/scan/egress"), { defaultLab } = await import("../worker/scan/lighthouse"), { findingsFor } = await import("../src/features/website-audit/rules");
const url = process.argv[2]; if (!url) throw new Error("usage: live-smoke.ts <url>");
const t = Date.now(), s = await scanSite(new URL(url), { egress: defaultEgress(), lab: defaultLab, signal: new AbortController().signal });
console.log(JSON.stringify({ finalUrl: s.finalUrl, coverage: s.coverage, seconds: Math.round((Date.now() - t) / 1000), metrics: Object.fromEntries(s.metrics.map((m) => [m.key, m.value ?? `unavailable: ${m.unavailableReason}`])), findings: findingsFor(s.metrics).map((f) => `${f.severity}: ${f.key}`) }, null, 1));
process.exit(0);
export {};
