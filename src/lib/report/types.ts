import type { Locale, SourceType } from "@contracts";
export type ReportKind = "website" | "business" | "estimate" | "competitor";
export interface ReportView {
  id: string; kind: ReportKind; title: string; status: "succeeded" | "partial"; sourceType: SourceType;
  schemaVersion: number; engineVersion: string; createdAt: string; expiresAt: string; previousReportId: string | null;
  input: Record<string, unknown>; result: unknown;
}
/** What a report says, independent of where it is drawn. Web page and PDF render the same document. */
export interface ReportDoc { brand: string; title: string; meta: [label: string, value: string][]; notices: string[]; sections: Section[] }
export interface Section { title: string; blocks: Block[] }
export interface Cell { text: string; na?: boolean; best?: boolean }
export type Tone = "critical" | "high" | "medium" | "low" | "info" | "good";
export type Block =
  | { type: "text"; text: string } | { type: "list"; items: string[] }
  | { type: "stats"; items: { label: string; value: string; na?: boolean }[] }
  | { type: "items"; items: { title: string; tag?: { tone: Tone; label: string }; body?: string; evidence?: { label: string; lines: string[] }; action?: { label: string; text: string } }[] }
  | { type: "table"; caption: string; head: string[]; rows: { header: string; cells: Cell[] }[]; foot?: { header: string; cells: Cell[] }[] };
/** The parts of next-intl that builders use; the browser and the worker both provide it. */
export interface Kit {
  locale: Locale;
  t: (key: string, params?: Record<string, string | number>) => string;
  number: (n: number, o?: { maximumFractionDigits?: number; minimumFractionDigits?: number; style?: "decimal" | "percent" }) => string;
  date: (iso: string, withTime?: boolean) => string;
}
