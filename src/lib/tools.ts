export const TOOLS = [
  { key: "website", slug: "website-auditor" }, { key: "business", slug: "business-auditor" }, { key: "calculator", slug: "cost-calculator" },
  { key: "competitor", slug: "competitor-analyzer" }, { key: "proposal", slug: "proposal-generator" },
] as const;
/** These open remote pages in a browser, so they need the worker. */
export const NEEDS_WORKER: readonly string[] = ["website", "competitor"];
export type ToolKey = (typeof TOOLS)[number]["key"];
