import { NextResponse } from "next/server";
import { authProvider, writeSession } from "@/lib/auth";
import { route } from "@/server/handler";

/** Gives this browser its own private space. Nobody types anything; the cookie is the only key to it. Many phones share one address, hence the generous limit. */
export const POST = route({ auth: "optional", limit: { name: "guest", max: 60, window: 3600 } }, async ({ user, requestId }) => {
  if (user) return null;
  const res = NextResponse.json({ data: null, requestId }, { status: 201 });
  writeSession(res, await authProvider().createGuest());
  return res;
});
