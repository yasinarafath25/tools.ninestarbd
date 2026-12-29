import { ImportRequest, LocaleSchema } from "@contracts";
import { route } from "@/server/handler";
import { importReport } from "@/server/proposals";
export const POST = route({ auth: "user", body: ImportRequest.extend({ locale: LocaleSchema.default("en") }) }, (c) => importReport(c, c.params.id!));
