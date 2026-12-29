import { ShareRequest } from "@contracts";
import { created, route } from "@/server/handler";
import { shareRevision } from "@/server/proposals";
/** The token appears in this response only; the database keeps its hash. */
export const POST = route({ auth: "user", body: ShareRequest }, async (c) => created(await shareRevision(c.userId, c.params.id!, c.body.expiresAt)));
