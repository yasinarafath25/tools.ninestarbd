import { DeleteAccount, ProfilePatch } from "@contracts";
import { NextResponse } from "next/server";
import { authProvider, clearSession } from "@/lib/auth";
import { asUser } from "@/lib/db";
import { ApiError } from "@/server/errors";
import { OWNER } from "@/server/owner";
import { route } from "@/server/handler";

export const GET = route({ auth: "optional", owner: true }, async ({ user, owner }) => {
  if (owner) return { user: { id: OWNER, email: "" }, role: "admin", displayName: "" };
  if (!user) return { user: null, role: null, displayName: "" };
  const r = await asUser(user.id, (tx) => tx.one<{ role: string | null; display_name: string | null }>("select public.staff_role() as role, (select display_name from public.profiles where user_id=$1) as display_name", [user.id]));
  return { user, role: r?.role ?? null, displayName: r?.display_name ?? "" };
});
export const PATCH = route({ auth: "user", body: ProfilePatch }, async ({ userId, body }) => {
  await asUser(userId, async (tx) => {
    await tx.query("insert into public.profiles (user_id) values ($1) on conflict do nothing", [userId]);
    await tx.query("update public.profiles set display_name=coalesce($2,display_name), locale=coalesce($3,locale) where user_id=$1", [userId, body.displayName ?? null, body.locale ?? null]);
  });
  return null;
});
/** Deletes the account and, through cascades, every report, client, proposal and job it owns. Stored PDFs go in the next retention sweep. */
export const DELETE = route({ auth: "user", body: DeleteAccount, limit: { name: "delete-account", max: 10, window: 3600 } }, async ({ user, body, requestId }) => {
  if (!(await authProvider().deleteUser(user!, body.password))) throw new ApiError("INVALID_CREDENTIALS");
  const res = NextResponse.json({ data: null, requestId });
  clearSession(res);
  return res;
});
