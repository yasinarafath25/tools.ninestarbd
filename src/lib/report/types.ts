import type { Locale, SourceType } from "@contracts";
export type ReportKind = "website" | "business" | "estimate" | "competitor";
export interface ReportView {
  id: string; kind: ReportKind; title: string; status: "succeeded" | "partial"; sourceType: SourceType;
  schemaVersion: number; engineVersion: string; createdAt: string; expiresAt: string; previousReportId: string | null;
  input: Record<string, unknown>; result: unknown;
}
/** What a report says, independent of where it is drawn. Web page and PDF render the same document. */
export type Level = "good" | "fair" | "poor" | "none";
export interface Slice { label: string; value: number; text: string; color: string }
export type Scene = "lock" | "calendar" | "shield" | "search" | "heading" | "levels" | "headings" | "length" | "frame" | "file" | "leak" | "camera" | "image" | "language" | "phone" | "hops" | "error";
/** The picture beside a finding: a measured value where there is one, otherwise a drawing of the problem. */
export type Art =
  | { type: "ring"; value: number; text: string; level: Level; status: string }
  | { type: "meter"; value: number; text: string; max: number; good: number; poor: number; level: Level; status: string; hint: string }
  | { type: "dots"; bad: number; total: number; text: string }
  | { type: "scene"; scene: Scene; figure?: string };
/** Charts carry their numbers as text too, so nothing depends on color or on seeing the shape. */
export type Chart =
  | { type: "gauges"; items: { label: string; value: number | null; text: string; level: Level; status: string }[] }
  | { type: "donut"; center: string; centerLabel: string; slices: Slice[] }
  | { type: "bars"; rows: { label: string; value: number | null; text: string; level: Level; status?: string }[] }
  | { type: "ranges"; max: number; rows: { label: string; low: number; high: number; text: string; color?: string }[] }
  | { type: "meters"; rows: { label: string; value: number | null; text: string; max: number; good: number; poor: number; level: Level; status: string; hint: string }[] }
  | { type: "checks"; items: { label: string; level: Level; text: string }[] }
  | { type: "compare"; series: string[]; groups: { label: string; note?: string; max?: number; values: { value: number | null; text: string }[] }[] }
  | { type: "timeline"; rows: { label: string; length: number; text: string }[] };
export type Hero =
  | { type: "ring"; value: number | null; text: string; unit?: string; label: string; level: Level; status: string }
  | { type: "donut"; center: string; centerLabel: string; slices: Slice[] } | { type: "plaque"; label: string; lines: string[]; note?: string };
export interface ReportDoc { hero?: Hero; brand: string; title: string; meta: [label: string, value: string][]; notices: string[]; sections: Section[] }
export interface Section { title: string; blocks: Block[] }
export interface Cell { text: string; na?: boolean; best?: boolean }
export type Tone = "critical" | "high" | "medium" | "low" | "info" | "good";
export type Block =
  | { type: "chart"; chart: Chart }
  | { type: "text"; text: string } | { type: "list"; items: string[] }
  | { type: "stats"; items: { label: string; value: string; na?: boolean }[] }
  | { type: "items"; items: { title: string; art?: Art; tag?: { tone: Tone; label: string }; body?: string; evidence?: { label: string; lines: string[] }; action?: { label: string; text: string } }[] }
  | { type: "table"; caption: string; head: string[]; rows: { header: string; cells: Cell[] }[]; foot?: { header: string; cells: Cell[] }[] };
/** The parts of next-intl that builders use; the browser and the worker both provide it. */
export interface Kit {
  locale: Locale;
  t: (key: string, params?: Record<string, string | number>) => string;
  number: (n: number, o?: { maximumFractionDigits?: number; minimumFractionDigits?: number; style?: "decimal" | "percent" }) => string;
  date: (iso: string, withTime?: boolean) => string;
}
