import { LeadPatch } from "@contracts";
import { route } from "@/server/handler";
import { patchLead } from "@/server/leads";
export const PATCH = route({ auth: "staff", body: LeadPatch }, (c) => patchLead(c.userId, c.params.id!, c.body));
