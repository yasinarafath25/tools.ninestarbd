import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { asService } from "@/lib/db";
import { env } from "@/lib/env";
import { log } from "@/lib/log";
import { sha256 } from "@/lib/security/tokens";
import { settings } from "@/lib/settings";
import { storage } from "@/lib/storage";

/** Daily cleanup for hosting without a worker. The worker runs the same database function every hour. */
export async function GET(req: Request) {
  const e = env(), same = (a: string, b: string) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));
  if (!e.CRON_SECRET || !same(req.headers.get("authorization") ?? "", `Bearer ${e.CRON_SECRET}`)) return NextResponse.json({ error: { code: "NOT_FOUND" } }, { status: 404 });
  try {
    const s = await settings();
    const gone = await asService((tx) => tx.query<{ run_retention: string }>("select * from public.run_retention($1,$2)", [s.retentionLeadDays, s.retentionLogDays]));
    if (gone.length) await storage().remove(gone.map((r) => r.run_retention));
    log.info("retention.done", { files: gone.length }); return NextResponse.json({ data: { files: gone.length } }, { headers: { "cache-control": "no-store" } });
  } catch (x) { log.error("retention.failed", x); return NextResponse.json({ error: { code: "INTERNAL" } }, { status: 500 }); }
}
