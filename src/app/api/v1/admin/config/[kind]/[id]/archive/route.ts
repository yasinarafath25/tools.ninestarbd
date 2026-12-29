import { archiveConfig, kindOf } from "@/server/admin";
import { route } from "@/server/handler";
export const POST = route({ auth: "admin" }, (c) => archiveConfig(c.userId, kindOf(c.params.kind), c.params.id!));
