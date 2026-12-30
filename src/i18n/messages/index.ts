import type { Locale } from "@contracts";
import { admin } from "./admin";
import { audit } from "./audit";
import { business } from "./business";
import { competitor } from "./competitor";
import { control } from "./control";
import { dash } from "./dash";
import { estimate } from "./estimate";
import { legal } from "./legal";
import { proposal } from "./proposal";
import { site } from "./site";
import { pick, type Tree } from "./types";

export const tree = { ...site, ...legal, ...audit, ...business, ...estimate, ...competitor, ...proposal, ...dash, ...admin, ...control } as const satisfies Tree;
export const messagesFor = (locale: Locale) => pick(tree, locale);
export type Messages = ReturnType<typeof messagesFor>;
