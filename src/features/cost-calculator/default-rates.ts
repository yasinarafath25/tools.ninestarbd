import type { Currency, RateCardConfig } from "@contracts";
export const RATE_CARD_VERSION = "2026.12-owner";
export const RATE_CARD_CURRENCY: Currency = "USD";
/**
 * Hourly rates: given by the owner on 2026-12-30. Everything else (hours per item, contingency, weekly capacity) is still a
 * developer estimate, so the card is seeded without owner approval.
 */
export const DEFAULT_RATE_CARD: RateCardConfig = {
  hourlyRateMinor: { low: 1000, high: 8000 }, contingencyBps: { low: 1000, high: 2000 }, weeklyCapacityHours: 60,
  base: { website: { low: 24, high: 40 }, ecommerce: { low: 60, high: 100 }, mobile: { low: 80, high: 130 }, custom: { low: 70, high: 120 } },
  features: {
    cms: { hours: { low: 12, high: 24 }, projectTypes: ["website", "ecommerce", "custom"] }, blog: { hours: { low: 6, high: 12 }, projectTypes: ["website", "ecommerce"], requires: ["cms"] },
    contact_forms: { hours: { low: 3, high: 6 }, projectTypes: ["website", "ecommerce", "mobile", "custom"] }, accounts: { hours: { low: 16, high: 30 }, projectTypes: ["website", "ecommerce", "mobile", "custom"] },
    catalog: { hours: { low: 16, high: 30 }, projectTypes: ["website", "ecommerce", "mobile", "custom"] }, cart_checkout: { hours: { low: 24, high: 44 }, projectTypes: ["ecommerce", "mobile", "custom"], requires: ["catalog"] },
    payments: { hours: { low: 16, high: 32 }, projectTypes: ["ecommerce", "mobile", "custom", "website"] }, booking: { hours: { low: 24, high: 48 }, projectTypes: ["website", "mobile", "custom"] },
    inventory: { hours: { low: 32, high: 64 }, projectTypes: ["ecommerce", "mobile", "custom"], requires: ["accounts"] }, pos: { hours: { low: 48, high: 90 }, projectTypes: ["custom"], requires: ["accounts", "inventory"] },
    crm: { hours: { low: 40, high: 80 }, projectTypes: ["custom"], requires: ["accounts"] }, reports: { hours: { low: 16, high: 36 }, projectTypes: ["ecommerce", "mobile", "custom"] },
    notifications: { hours: { low: 8, high: 18 }, projectTypes: ["website", "ecommerce", "mobile", "custom"] }, chat: { hours: { low: 20, high: 44 }, projectTypes: ["website", "ecommerce", "mobile", "custom"] },
    search: { hours: { low: 8, high: 20 }, projectTypes: ["website", "ecommerce", "mobile", "custom"] }, roles: { hours: { low: 10, high: 22 }, projectTypes: ["ecommerce", "mobile", "custom"], requires: ["accounts"] },
    file_uploads: { hours: { low: 6, high: 14 }, projectTypes: ["website", "ecommerce", "mobile", "custom"] }, offline: { hours: { low: 24, high: 56 }, projectTypes: ["mobile", "custom"] }, maps: { hours: { low: 6, high: 14 }, projectTypes: ["website", "ecommerce", "mobile", "custom"] },
  },
  platform: { low: 40, high: 80 }, integration: { low: 12, high: 28 }, language: { low: 6, high: 14 },
  design: { template: { low: 6, high: 12 }, custom: { low: 24, high: 44 }, premium: { low: 48, high: 90 } }, complexityBps: { simple: 8500, standard: 10000, complex: 14000 },
  maintenanceMonthly: { basic: { low: 3, high: 6 }, active: { low: 10, high: 20 } },
};
/** Currencies offered besides the base currency. The owner asked for taka only. */
export const DEFAULT_FX = [{ base: "USD", quote: "BDT", rate: "125.34", effectiveAt: "2026-12-28T00:00:00Z", source: "Bangladesh Bank interbank average for 28 December 2026, as reported by the press" }] as const;
