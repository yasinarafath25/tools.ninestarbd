import { ConfigPublish } from "@contracts";
import { kindOf, publishConfig } from "@/server/admin";
import { route } from "@/server/handler";
export const POST = route({ auth: "admin", body: ConfigPublish }, (c) => publishConfig(c.userId, kindOf(c.params.kind), c.params.id!, c.body));
