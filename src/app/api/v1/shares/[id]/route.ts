import { route } from "@/server/handler";
import { revokeShare } from "@/server/proposals";
export const DELETE = route({ auth: "user" }, (c) => revokeShare(c.userId, c.params.id!));
