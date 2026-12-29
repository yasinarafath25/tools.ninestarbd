import { route } from "@/server/handler";
import { leadReport } from "@/server/leads";
export const GET = route({ auth: "staff" }, (c) => leadReport(c.userId, c.params.id!));
