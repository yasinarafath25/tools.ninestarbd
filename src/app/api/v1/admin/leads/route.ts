import { route } from "@/server/handler";
import { listLeads } from "@/server/leads";
export const GET = route({ auth: "staff" }, (c) => listLeads(c.userId, c.req.nextUrl.searchParams));
