import { FxCreate } from "@contracts";
import { addFx, listFx } from "@/server/admin";
import { created, route } from "@/server/handler";
export const GET = route({ auth: "admin" }, (c) => listFx(c.userId));
export const POST = route({ auth: "admin", body: FxCreate }, async (c) => created(await addFx(c.userId, c.body)));
