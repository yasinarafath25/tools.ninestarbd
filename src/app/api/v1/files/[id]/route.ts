import { asService } from "@/lib/db";
import { verifyFile } from "@/lib/security/tokens";
import { storage } from "@/lib/storage";
import { ApiError } from "@/server/errors";
import { route } from "@/server/handler";
/** Links are signed after authorization and live for five minutes. */
export const GET = route({ auth: "none" }, async ({ params, req }) => {
  const q = req.nextUrl.searchParams;
  if (!verifyFile(params.id!, q.get("exp"), q.get("sig"))) throw new ApiError("NOT_FOUND");
  const f = await asService((tx) => tx.one<{ storage_path: string }>("select storage_path from public.report_files where id=$1 and expires_at > now()", [params.id]));
  const data = f && (await storage().get(f.storage_path));
  if (!data) throw new ApiError("NOT_FOUND");
  return new Response(data as BodyInit, { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="nst-${params.id!.slice(0, 8)}.pdf"`, "cache-control": "private, no-store", "x-robots-tag": "noindex" } });
});
