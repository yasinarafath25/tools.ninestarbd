import { GeneralSettings } from "@contracts";
import { asService, type Tx } from "@/lib/db";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { unseal } from "@/lib/security/secrets";
import type { ToolKey } from "@/lib/tools";

export interface SiteSettings extends GeneralSettings { pagespeedKey: string | null; keySource: "admin" | "env" | null }
const FRESH_MS = 10_000;
let cached: { at: number; value: SiteSettings } | undefined;
export const forgetSettings = () => { cached = undefined; };
function defaults(): GeneralSettings { const e = env(); return { scansAnonymous: e.SCANS_PER_HOUR_ANONYMOUS, scansUser: e.SCANS_PER_HOUR_USER, retentionLeadDays: e.RETENTION_LEAD_DAYS, retentionLogDays: e.RETENTION_LOG_DAYS, closedTools: [], announcement: { en: "", bn: "", ar: "" } }; }

/** What the admin saved, over the environment's defaults. A change reaches every server within ten seconds. */
export async function settings(run: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T> = asService): Promise<SiteSettings> {
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.value;
  const base = defaults(), envKey = env().PAGESPEED_API_KEY ?? null; let value: SiteSettings = { ...base, pagespeedKey: envKey, keySource: envKey ? "env" : null };
  try {
    const rows = await run((tx) => tx.query<{ key: string; value_json: object; secret: string | null }>("select key, value_json, secret from public.app_settings"));
    const saved = GeneralSettings.partial().safeParse(rows.find((r) => r.key === "general")?.value_json ?? {}), own = unseal(rows.find((r) => r.key === "pagespeed")?.secret ?? null);
    value = { ...base, ...(saved.success ? saved.data : {}), ...(own ? { pagespeedKey: own, keySource: "admin" as const } : { pagespeedKey: envKey, keySource: envKey ? ("env" as const) : null }) };
  } catch (e) {
    // 42P01: this database does not have the table yet, so the environment decides. Otherwise keep the last known values.
    if ((e as { code?: string }).code !== "42P01") { log.error("settings.load", e); if (cached) return cached.value; }
  }
  cached = { at: Date.now(), value };
  return value;
}
export const scansOpen = async () => env().WORKER_ENABLED || !!(await settings()).pagespeedKey;
export type ToolState = "open" | "closed" | "soon";
export async function toolState(tool: ToolKey): Promise<ToolState> { return (await settings()).closedTools.includes(tool) ? "closed" : (tool === "website" || tool === "competitor") && !(await scansOpen()) ? "soon" : "open"; }
