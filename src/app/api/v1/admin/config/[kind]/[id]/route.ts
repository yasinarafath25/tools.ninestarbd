import { ConfigPatch } from "@contracts";
import { deleteConfig, kindOf, patchConfig } from "@/server/admin";
import { route } from "@/server/handler";
export const PATCH = route({ auth: "admin", body: ConfigPatch }, (c) => patchConfig(c.userId, kindOf(c.params.kind), c.params.id!, c.body));
export const DELETE = route({ auth: "admin" }, (c) => deleteConfig(c.userId, kindOf(c.params.kind), c.params.id!));
