import { getTranslations } from "next-intl/server";
import type { ComponentType } from "react";
import { Alert } from "@/components/ui";
import { BusinessPanel } from "./business-audit/panel";
import { CompetitorPanel } from "./competitor/panel";
import { CalculatorPanel } from "./cost-calculator/panel";
import { WebsitePanel } from "./website-audit/panel";
import type { ToolKey } from "@/lib/tools";

async function NotReady() { return <Alert tone="notice">{(await getTranslations("common"))("unavailable")}</Alert>; }
export const TOOL_PANELS: Record<ToolKey, ComponentType> = { website: WebsitePanel, business: BusinessPanel, calculator: CalculatorPanel, competitor: CompetitorPanel, proposal: NotReady };
