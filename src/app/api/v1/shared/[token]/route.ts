import { NextResponse } from "next/server";
import { route } from "@/server/handler";
import { readShared } from "@/server/proposals";
export const GET = route({ auth: "none", limit: { name: "shared", max: 120, window: 600 } }, async (c) => NextResponse.json({ data: await readShared(c.params.token!), requestId: c.requestId }, { headers: { "x-robots-tag": "noindex, nofollow" } }));
