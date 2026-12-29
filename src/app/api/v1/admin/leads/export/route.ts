import { route } from "@/server/handler";
import { exportLeads } from "@/server/leads";
export const GET = route({ auth: "admin" }, async (c) => new Response(await exportLeads(c.userId), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="leads.csv"', "cache-control": "no-store" } }));
