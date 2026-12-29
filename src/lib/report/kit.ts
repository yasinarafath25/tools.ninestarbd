import type { Locale } from "@contracts";
import { createFormatter, createTranslator } from "use-intl/core";
import type { Kit } from "./types";

export function makeKit(locale: Locale, messages: object): Kit {
  const t = createTranslator({ locale, messages: messages as never, onError(e) { throw e; } }) as unknown as Kit["t"], f = createFormatter({ locale, timeZone: "UTC" });
  return { locale, t, number: (n, o) => f.number(n, o), date: (iso, time) => f.dateTime(new Date(iso), { dateStyle: "long", ...(time ? { timeStyle: "short" as const } : {}) }) + (time ? " UTC" : "") };
}
