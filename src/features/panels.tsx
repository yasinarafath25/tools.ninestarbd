import { getTranslations } from "next-intl/server";
import type { ComponentType } from "react";
import { Alert } from "@/components/ui";
import type { ToolKey } from "@/lib/tools";

async function NotReady() { return <Alert tone="notice">{(await getTranslations("common"))("unavailable")}</Alert>; }
export const TOOL_PANELS: Record<ToolKey, ComponentType> = { website: NotReady, business: NotReady, calculator: NotReady, competitor: NotReady, proposal: NotReady };
