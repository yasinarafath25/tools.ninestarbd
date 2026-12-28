import { Credentials } from "@contracts";
import { NextResponse } from "next/server";
import { authProvider, EmailTaken, writeSession } from "@/lib/auth";
import { ApiError } from "@/server/errors";
import { route } from "@/server/handler";

export const POST = route({ auth: "none", body: Credentials, limit: { name: "sign-up", max: 20, window: 3600 } }, async ({ body, requestId }) => {
  const { session } = await authProvider().signUp(body.email, body.password).catch((e) => { throw e instanceof EmailTaken ? new ApiError("EMAIL_TAKEN") : e; });
  const res = NextResponse.json({ data: { signedIn: session !== null }, requestId }, { status: 201 });
  if (session) writeSession(res, session);
  return res;
});
