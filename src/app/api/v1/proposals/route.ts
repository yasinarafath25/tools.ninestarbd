import { ProposalCreate } from "@contracts";
import { requireTool } from "@/server/scans";
import { created, route } from "@/server/handler";
import { createProposal, listProposals } from "@/server/proposals";
export const GET = route({ auth: "user" }, (c) => listProposals(c.userId, c.req.nextUrl.searchParams));
export const POST = route({ auth: "user", body: ProposalCreate, idempotent: true }, async (c) => { await requireTool("proposal"); return created(await createProposal(c)); });
