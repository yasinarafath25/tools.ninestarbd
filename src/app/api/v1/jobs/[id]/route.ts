import { route } from "@/server/handler";
import { readJob } from "@/server/jobs";
export const GET = route({ auth: "optional" }, (c) => readJob(c.params.id!, c));
