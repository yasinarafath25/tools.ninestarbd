import { settings } from "@/lib/settings";
import { log } from "@/lib/log";
import { storage } from "@/lib/storage";
import { tx } from "./db";

let suspects = new Set<string>();
/**
 * Deletes expired rows and their files. Files without a row (left by cascades such as account deletion)
 * go only after two sweeps in a row, so a PDF whose row is still being committed is never removed.
 */
export async function runRetention() {
  const e = await settings(tx);
  const gone = (await tx((t) => t.query<{ run_retention: string }>("select * from public.run_retention($1,$2)", [e.retentionLeadDays, e.retentionLogDays]))).map((r) => r.run_retention);
  const orphans = new Set<string>();
  for (const key of await storage().list()) {
    const r = await tx((t) => t.one<{ ok: boolean }>("select public.storage_path_exists($1) as ok", [key]));
    if (!r?.ok) orphans.add(key);
  }
  const doomed = [...new Set([...gone, ...[...orphans].filter((k) => suspects.has(k))])];
  await storage().remove(doomed);
  suspects = orphans;
  log.info("retention.done", { files: doomed.length });
  return doomed.length;
}
