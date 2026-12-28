export const TOOLS = [
  { key: "website", slug: "website-auditor" }, { key: "business", slug: "business-auditor" }, { key: "calculator", slug: "cost-calculator" },
  { key: "competitor", slug: "competitor-analyzer" }, { key: "proposal", slug: "proposal-generator" },
] as const;
export type ToolKey = (typeof TOOLS)[number]["key"];
