import { NextResponse } from "next/server";
import { asService } from "@/lib/db";
import { env } from "@/lib/env";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    env();
    const r = await asService((tx) => tx.one<{ oldest: number | null }>("select extract(epoch from now()-min(created_at))::int as oldest from public.jobs where status='queued'"));
    return NextResponse.json({ status: "ok", oldestQueuedSeconds: r?.oldest ?? 0 }, { headers: { "cache-control": "no-store" } });
  } catch { return NextResponse.json({ status: "unavailable" }, { status: 503, headers: { "cache-control": "no-store" } }); }
}
