import { route } from "@/server/handler";
import { listReports } from "@/server/reports";
export const GET = route({ auth: "user" }, (c) => listReports(c.userId, c.req.nextUrl.searchParams));
