import type { GeneralSettings, SettingsPatch } from "@contracts";
import type { z } from "zod";
import { asService } from "@/lib/db";
import { seal } from "@/lib/security/secrets";
import { forgetSettings, settings } from "@/lib/settings";
import { ApiError } from "./errors";
import { audit } from "./leads";

export async function readSettings() {
  forgetSettings(); const { pagespeedKey, keySource, ...general } = await settings();
  return { ...general, pagespeed: { source: keySource, ending: pagespeedKey ? pagespeedKey.slice(-4) : null } };
}
/** Google answers a request without an address differently for a working key and for a bad one, and it costs no measurement. */
export async function keyWorks(key: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    const r = await fetcher("https://www.googleapis.com/pagespeedonline/v5/runPagespeed", { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(10_000) });
    return r.status !== 401 && r.status !== 403 && !(await r.text()).includes("API_KEY_INVALID");
  } catch { throw new ApiError("UNAVAILABLE"); }
}
export async function saveSettings(actor: string, b: z.infer<typeof SettingsPatch>, check: typeof keyWorks = keyWorks) {
  const { pagespeedKey, ...general } = b; if (pagespeedKey && !(await check(pagespeedKey))) throw new ApiError("VALIDATION", { pagespeedKey: "rejected" });
  await asService(async (tx) => {
    if (Object.keys(general).length) await tx.query("insert into public.app_settings (key, value_json) values ('general',$1) on conflict (key) do update set value_json = public.app_settings.value_json || excluded.value_json", [JSON.stringify(general satisfies Partial<GeneralSettings>)]);
    if (pagespeedKey === null) await tx.query("delete from public.app_settings where key='pagespeed'"); else if (pagespeedKey) await tx.query("insert into public.app_settings (key, secret) values ('pagespeed',$1) on conflict (key) do update set secret=excluded.secret", [seal(pagespeedKey)]);
    await audit(tx, actor, "settings.changed", "settings", null, { fields: Object.keys(b).sort().join(",") }, "service_role");
  });
  return readSettings();
}
