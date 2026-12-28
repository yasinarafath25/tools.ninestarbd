import type { Locale } from "@contracts";
import { legal } from "./legal";
import { site } from "./site";
import { pick, type Tree } from "./types";

export const tree = { ...site, ...legal } as const satisfies Tree;
export const messagesFor = (locale: Locale) => pick(tree, locale);
export type Messages = ReturnType<typeof messagesFor>;
