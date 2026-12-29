import { ClientInput } from "@contracts";
import { created, route } from "@/server/handler";
import { createClient, listClients } from "@/server/proposals";
export const GET = route({ auth: "user" }, (c) => listClients(c.userId, c.req.nextUrl.searchParams));
export const POST = route({ auth: "user", body: ClientInput, idempotent: true }, async (c) => created(await createClient(c)));
