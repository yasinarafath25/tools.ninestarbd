import { defaultLab } from "../scan/lighthouse";
import { closePdfBrowser } from "../pdf/render";
import type { Handlers } from "../queue/runner";
import { competitorHandler } from "./competitor";
import { reportPdfHandler, revisionPdfHandler } from "./pdf";
import { websiteHandler } from "./website";
export const handlers: Handlers = { website_audit: websiteHandler(defaultLab), competitor_audit: competitorHandler(defaultLab), report_pdf: reportPdfHandler, revision_pdf: revisionPdfHandler };
export const shutdownHandlers = closePdfBrowser;
