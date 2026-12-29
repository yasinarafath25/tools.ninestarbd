import { closePdfBrowser } from "../pdf/render";
import type { Handlers } from "../queue/runner";
import { competitorHandler } from "./competitor";
import { reportPdfHandler } from "./pdf";
import { websiteHandler } from "./website";
export const handlers: Handlers = { website_audit: websiteHandler, competitor_audit: competitorHandler, report_pdf: reportPdfHandler };
export const shutdownHandlers = closePdfBrowser;
