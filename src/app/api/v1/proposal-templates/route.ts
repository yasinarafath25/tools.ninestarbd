import { route } from "@/server/handler";
import { listTemplates } from "@/server/proposals";
export const GET = route({ auth: "user" }, (c) => listTemplates(c.userId));
