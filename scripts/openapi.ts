import { writeFileSync } from "node:fs";
import { openApi } from "../src/server/openapi";
writeFileSync("docs/openapi.json", JSON.stringify(openApi(), null, 2) + "\n");
