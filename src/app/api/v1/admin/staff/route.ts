import { listStaff } from "@/server/admin";
import { route } from "@/server/handler";
export const GET = route({ auth: "admin" }, () => listStaff());
