import { z } from "zod";
import { route } from "@/server/handler";
import { publishProposal } from "@/server/proposals";
export const POST = route({ auth: "user", body: z.strictObject({ lockVersion: z.number().int().min(1) }) }, (c) => publishProposal(c.userId, c.params.id!, c.body.lockVersion));
