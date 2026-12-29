import type { Locale } from "@contracts";
import { audit } from "./audit";
import { business } from "./business";
import { competitor } from "./competitor";
import { estimate } from "./estimate";
import { legal } from "./legal";
import { site } from "./site";
import { pick, type Tree } from "./types";

export const tree = { ...site, ...legal, ...audit, ...business, ...estimate, ...competitor } as const satisfies Tree;
export const messagesFor = (locale: Locale) => pick(tree, locale);
export type Messages = ReturnType<typeof messagesFor>;
