import type { ComponentType } from "react";
import type { ToolKey } from "@/lib/tools";
import { BusinessPanel } from "./business-audit/panel";
import { CompetitorPanel } from "./competitor/panel";
import { CalculatorPanel } from "./cost-calculator/panel";
import { ProposalPanel } from "./proposal/panel";
import { WebsitePanel } from "./website-audit/panel";
export const TOOL_PANELS: Record<ToolKey, ComponentType> = { website: WebsitePanel, business: BusinessPanel, calculator: CalculatorPanel, competitor: CompetitorPanel, proposal: ProposalPanel };
