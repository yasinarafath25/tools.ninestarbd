import { route } from "@/server/handler";
import { deleteReport, readReport } from "@/server/reports";
export const GET = route({ auth: "optional" }, (c) => readReport(c.params.id!, c));
export const DELETE = route({ auth: "optional" }, (c) => deleteReport(c.params.id!, c));
