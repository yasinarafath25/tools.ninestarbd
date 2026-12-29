import { ProposalPatch } from "@contracts";
import { route } from "@/server/handler";
import { deleteProposal, patchProposal, readProposal } from "@/server/proposals";
export const GET = route({ auth: "user" }, (c) => readProposal(c.userId, c.params.id!));
export const PATCH = route({ auth: "user", body: ProposalPatch }, (c) => patchProposal(c.userId, c.params.id!, c.body));
export const DELETE = route({ auth: "user" }, (c) => deleteProposal(c.userId, c.params.id!));
