import { route } from "@/server/handler";
import { cancelJob } from "@/server/jobs";
export const POST = route({ auth: "optional" }, (c) => cancelJob(c.params.id!, c));
