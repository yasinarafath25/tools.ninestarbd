import type { Kit, ReportDoc, ReportKind, ReportView } from "@/lib/report/types";
import { businessDoc } from "./business-audit/doc";
import { websiteDoc } from "./website-audit/doc";
const builders: Partial<Record<ReportKind, (k: Kit, r: ReportView) => ReportDoc>> = { website: websiteDoc, business: businessDoc };
export function buildDoc(k: Kit, r: ReportView): ReportDoc { const b = builders[r.kind]; if (!b) throw new Error(`no document for ${r.kind}`); return b(k, r); }
