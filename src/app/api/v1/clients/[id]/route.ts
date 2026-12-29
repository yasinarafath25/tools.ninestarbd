import { ClientInput } from "@contracts";
import { route } from "@/server/handler";
import { deleteClient, updateClient } from "@/server/proposals";
export const PATCH = route({ auth: "user", body: ClientInput }, (c) => updateClient(c.userId, c.params.id!, c.body));
export const DELETE = route({ auth: "user" }, (c) => deleteClient(c.userId, c.params.id!));
