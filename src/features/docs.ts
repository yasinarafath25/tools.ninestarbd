import type { Kit, ReportDoc, ReportKind, ReportView } from "@/lib/report/types";
import { businessDoc } from "./business-audit/doc";
import { competitorDoc } from "./competitor/doc";
import { estimateDoc } from "./cost-calculator/doc";
import { websiteDoc } from "./website-audit/doc";
const builders: Record<ReportKind, (k: Kit, r: ReportView) => ReportDoc> = { website: websiteDoc, business: businessDoc, estimate: estimateDoc, competitor: competitorDoc };
export function buildDoc(k: Kit, r: ReportView): ReportDoc { return builders[r.kind](k, r); }
