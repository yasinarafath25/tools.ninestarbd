import { LocaleSchema } from "@contracts";
import { z } from "zod";
import { asService } from "@/lib/db";
import { route } from "@/server/handler";
import { requestPdf } from "@/server/pdf";
import { findReport } from "@/server/reports";
export const POST = route({ auth: "optional", idempotent: true, body: z.strictObject({ locale: LocaleSchema }) }, (c) => asService(async (tx) => {
  const r = await findReport(tx, c.params.id!, c);
  return requestPdf(tx, c, "report_id", r.id, { ownerId: r.owner_id, anonHash: r.anonymous_token_hash });
}));
