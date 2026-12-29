import { ProposalCreate } from "@contracts";
import { created, route } from "@/server/handler";
import { createProposal, listProposals } from "@/server/proposals";
export const GET = route({ auth: "user" }, (c) => listProposals(c.userId, c.req.nextUrl.searchParams));
export const POST = route({ auth: "user", body: ProposalCreate, idempotent: true }, async (c) => created(await createProposal(c)));
