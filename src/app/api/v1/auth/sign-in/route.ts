import { Credentials } from "@contracts";
import { NextResponse } from "next/server";
import { authProvider, writeSession } from "@/lib/auth";
import { asService } from "@/lib/db";
import { sha256 } from "@/lib/security/tokens";
import { ApiError } from "@/server/errors";
import { consume, route } from "@/server/handler";

export const POST = route({ auth: "none", body: Credentials, limit: { name: "sign-in-ip", max: 60, window: 900 } }, async ({ body, requestId }) => {
  await asService((tx) => consume(tx, `sign-in:${sha256(body.email)}`, 10, 900));
  const s = await authProvider().signIn(body.email, body.password);
  if (!s) throw new ApiError("INVALID_CREDENTIALS");
  const res = NextResponse.json({ data: { signedIn: true }, requestId });
  writeSession(res, s);
  return res;
});
