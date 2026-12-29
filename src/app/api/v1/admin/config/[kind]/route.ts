import { ConfigCreate } from "@contracts";
import { createConfig, kindOf, listConfig } from "@/server/admin";
import { created, route } from "@/server/handler";
export const GET = route({ auth: "admin" }, (c) => listConfig(c.userId, kindOf(c.params.kind)));
export const POST = route({ auth: "admin", body: ConfigCreate }, async (c) => created(await createConfig(c.userId, kindOf(c.params.kind), c.body)));
