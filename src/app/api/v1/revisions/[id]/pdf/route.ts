import { LocaleSchema } from "@contracts";
import { z } from "zod";
import { asService } from "@/lib/db";
import { route } from "@/server/handler";
import { requestPdf } from "@/server/pdf";
import { ownedRevision } from "@/server/proposals";
export const POST = route({ auth: "user", idempotent: true, body: z.strictObject({ locale: LocaleSchema }) }, (c) => asService(async (tx) => {
  const r = await ownedRevision(tx, c.userId, c.params.id!);
  return requestPdf(tx, c, "revision_id", r.id, { ownerId: c.userId, anonHash: null });
}));
