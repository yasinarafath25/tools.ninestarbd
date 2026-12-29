import { AcceptRequest } from "@contracts";
import { route } from "@/server/handler";
import { acceptShared } from "@/server/proposals";
export const POST = route({ auth: "none", body: AcceptRequest, limit: { name: "accept", max: 20, window: 600 } }, (c) => acceptShared(c.params.token!, c.body));
