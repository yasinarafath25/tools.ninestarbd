import { route } from "@/server/handler";
import { claimReport } from "@/server/reports";
export const POST = route({ auth: "user" }, (c) => claimReport(c.params.id!, c));
