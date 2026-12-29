import { type BusinessRules, DOMAINS } from "@contracts";
export const BUSINESS_RULES_VERSION = "business-1.0.0-draft";
/** First draft. It is seeded unpublished; the owner approves it before public release. */
export const DEFAULT_BUSINESS_RULES: BusinessRules = {
  // Three questions of weight 1 per area, so every area counts equally.
  questions: DOMAINS.flatMap((domain) => ([1, 2, 3] as const).map((n) => ({ id: `${domain}_${n}` as const, domain, weight: 1 }))),
  recommendations: [
    { solution: "security", priority: "high", minMatches: 1, triggers: [{ question: "security_1", maxLevel: 1 }, { question: "security_2", maxLevel: 2 }, { question: "security_3", maxLevel: 1 }], preset: { projectType: "custom", features: ["accounts", "roles"] } },
    { solution: "website", priority: "high", minMatches: 2, triggers: [{ question: "website_1", maxLevel: 2 }, { question: "website_2", maxLevel: 2 }, { question: "website_3", maxLevel: 1 }], preset: { projectType: "website", features: ["cms", "contact_forms"] } },
    { solution: "crm", priority: "high", minMatches: 2, triggers: [{ question: "sales_1", maxLevel: 2 }, { question: "sales_2", maxLevel: 2 }, { question: "acquisition_1", maxLevel: 1 }, { question: "support_2", maxLevel: 1 }], preset: { projectType: "custom", features: ["accounts", "crm", "reports"] } },
    { solution: "pos", priority: "medium", minMatches: 2, industries: ["retail", "food", "health", "ecommerce"], triggers: [{ question: "sales_3", maxLevel: 2 }, { question: "inventory_3", maxLevel: 2 }, { question: "accounting_1", maxLevel: 2 }], preset: { projectType: "custom", features: ["accounts", "pos", "inventory", "reports"] } },
    { solution: "inventory", priority: "medium", minMatches: 2, triggers: [{ question: "inventory_1", maxLevel: 2 }, { question: "inventory_2", maxLevel: 2 }, { question: "inventory_3", maxLevel: 2 }], preset: { projectType: "custom", features: ["accounts", "inventory", "reports"] } },
    { solution: "booking", priority: "medium", minMatches: 2, industries: ["health", "education", "services", "travel", "food"], triggers: [{ question: "support_3", maxLevel: 2 }, { question: "website_3", maxLevel: 2 }], preset: { projectType: "website", features: ["cms", "accounts", "booking", "notifications"] } },
    { solution: "automation", priority: "low", minMatches: 2, triggers: [{ question: "automation_1", maxLevel: 1 }, { question: "automation_2", maxLevel: 1 }, { question: "automation_3", maxLevel: 1 }], preset: { projectType: "custom", features: ["accounts", "notifications", "reports"] } },
  ],
};
