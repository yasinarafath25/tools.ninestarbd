import { closePdfBrowser } from "../pdf/render";
import type { Handlers } from "../queue/runner";
import { reportPdfHandler } from "./pdf";
import { websiteHandler } from "./website";
export const handlers: Handlers = { website_audit: websiteHandler, report_pdf: reportPdfHandler };
export const shutdownHandlers = closePdfBrowser;
