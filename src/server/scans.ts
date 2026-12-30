import type { Tx } from "@/lib/db";
import { env } from "@/lib/env";
import { scansOpen, settings } from "@/lib/settings";
import type { ToolKey } from "@/lib/tools";
import { isFixtureHost } from "@/lib/security/fixtures";
import { checkUrl } from "@/lib/security/url-policy";
import { ApiError } from "./errors";
import { consume, type Ctx } from "./handler";

export function requireSafeUrl(field: string, raw: string): URL {
  const c = checkUrl(raw, isFixtureHost);
  if (!c.ok) throw new ApiError("UNSAFE_URL", { [field]: c.reason });
  return c.url;
}
/** Scans need either a hosted worker or a key for Google's lab, in which case the web app runs them itself. */
export const requireScans = async () => { if (!(await scansOpen())) throw new ApiError("NOT_OPEN"); };
export const requireWorker = () => { if (!env().WORKER_ENABLED) throw new ApiError("NOT_OPEN"); };
/** An admin can close a tool. Existing reports stay readable. */
export const requireTool = async (tool: ToolKey) => { if ((await settings()).closedTools.includes(tool)) throw new ApiError("NOT_OPEN"); };
/** One unit per scanned address, so a comparison of four sites costs four. */
export const chargeScans = async (tx: Tx, c: Ctx<unknown>, cost: number) => { const s = await settings(); return c.user ? consume(tx, `scan:user:${c.user.id}`, s.scansUser, 3600, cost) : consume(tx, `scan:ip:${c.ip}`, s.scansAnonymous, 3600, cost); };
