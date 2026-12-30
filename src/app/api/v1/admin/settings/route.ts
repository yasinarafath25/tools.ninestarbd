import { SettingsPatch } from "@contracts";
import { route } from "@/server/handler";
import { readSettings, saveSettings } from "@/server/settings";
export const GET = route({ auth: "admin" }, () => readSettings());
export const PATCH = route({ auth: "admin", body: SettingsPatch }, (c) => saveSettings(c.userId, c.body));
