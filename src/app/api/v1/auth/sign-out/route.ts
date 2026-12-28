import { NextResponse } from "next/server";
import { authProvider, clearSession, readSession } from "@/lib/auth";
import { route } from "@/server/handler";

export const POST = route({ auth: "none" }, async ({ req, requestId }) => {
  const s = readSession(req);
  if (s) await authProvider().signOut(s);
  const res = NextResponse.json({ data: null, requestId });
  clearSession(res);
  return res;
});
