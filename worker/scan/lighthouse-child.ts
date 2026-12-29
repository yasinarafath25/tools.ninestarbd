import lighthouse from "lighthouse";
// Runs in its own process so the parent can cap its memory and end it at any moment.
const [url, port] = process.argv.slice(2);
try {
  const r = await lighthouse(url, { port: Number(port), output: "json", logLevel: "silent", onlyCategories: ["performance", "accessibility", "best-practices", "seo"], maxWaitForLoad: 35_000, maxWaitForFcp: 25_000, disableFullPageScreenshot: true });
  const l = r?.lhr;
  if (!l || l.runtimeError) process.send!({ error: l?.runtimeError?.code ?? "NO_RESULT" });
  else process.send!({ version: l.lighthouseVersion, scores: Object.fromEntries(Object.entries(l.categories).map(([k, c]) => [k, c.score])), audits: Object.fromEntries(["largest-contentful-paint", "cumulative-layout-shift", "total-blocking-time"].map((k) => [k, l.audits[k]?.numericValue ?? null])) });
} catch { process.send!({ error: "CRASHED" }); }
setTimeout(() => process.exit(0), 200);
