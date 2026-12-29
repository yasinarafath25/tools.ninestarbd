import { LeadRequest } from "@contracts";
import { created, route } from "@/server/handler";
import { createLead } from "@/server/leads";
export const POST = route({ auth: "optional", body: LeadRequest, idempotent: true, limit: { name: "lead", max: 10, window: 3600 } }, async (c) => created(await createLead(c)));
