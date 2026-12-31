import { type CSSProperties, type ReactNode, useId } from "react";
import type { Chart, Hero, Level, Slice } from "./types";

/*
 * Depth is decoration only: every bar, ring and marker keeps its true length on a flat scale from zero.
 * Pure SVG and CSS without scripts or filters, so the web page, the browser's print and the worker's PDF match.
 */
export const SERIES = ["#0c8a62", "#3a6fe0", "#c98a1b", "#9a3f9e"] as const;
export const REST = "#8b9a93";
const LEVEL: Record<Level, { top: string; base: string; deep: string; mark: string }> = {
  good: { top: "#35c795", base: "#0c8a62", deep: "#075a40", mark: "✓" }, fair: { top: "#f4c04f", base: "#c98a1b", deep: "#87590a", mark: "!" },
  poor: { top: "#f2667a", base: "#cf2338", deep: "#8a1223", mark: "✕" }, none: { top: "#c3cfc9", base: "#8b9a93", deep: "#66746d", mark: "–" },
};
const shade = (hex: string, by: number) => `#${[1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16); return Math.round(by < 0 ? c * (1 + by) : c + (255 - c) * by).toString(16).padStart(2, "0"); }).join("")}`;
const paint = (c: string): CSSProperties => ({ "--top": shade(c, 0.35), "--base": c, "--deep": shade(c, -0.38) }) as CSSProperties;
const levelPaint = (l: Level): CSSProperties => ({ "--top": LEVEL[l].top, "--base": LEVEL[l].base, "--deep": LEVEL[l].deep }) as CSSProperties;
export const Status = ({ level, text }: { level: Level; text: string }) => <span className={`rd-status is-${level}`}><i aria-hidden="true">{LEVEL[level].mark}</i>{text}</span>;

const SWEEP = 270;
/** A raised ring. `value` runs from 0 to 100 over three quarters of a turn. */
export function Ring({ value, level, children, dark = false, size = 168 }: { value: number | null; level: Level; children: ReactNode; dark?: boolean; size?: number }) {
  const id = useId(), c = LEVEL[value === null ? "none" : level], arc = value === null ? 0 : (Math.max(0, Math.min(100, value)) / 100) * SWEEP;
  const ring = (stroke: string, width: number, dash: number, dy = 0, extra = {}) => <circle cx="100" cy={100 + dy} r="78" fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" pathLength={360} strokeDasharray={`${dash} 360`} transform={`rotate(135 100 ${100 + dy})`} {...extra} />;
  return (
    <div className={`rd-ring${dark ? " is-dark" : ""}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 200 208" aria-hidden="true"><defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c.top} /><stop offset="1" stopColor={c.base} /></linearGradient></defs>
        {ring(dark ? "#06130e" : "#cfdad4", 20, SWEEP, 1)}{ring(dark ? "#1c4234" : "#e9efec", 16, SWEEP, 2)}
        {arc > 0 && <>{ring(c.deep, 18, arc, 5)}{ring(`url(#${id})`, 18, arc)}{ring("#ffffff", 3, arc, -4, { opacity: 0.45 })}</>}</svg>
      <div className="rd-ring-in">{children}</div>
    </div>
  );
}
/** Parts of a whole. Every part is also named with its value in the legend beside it. */
export function Donut({ slices, children, dark = false }: { slices: Slice[]; children: ReactNode; dark?: boolean }) {
  const total = slices.reduce((s, x) => s + x.value, 0), gap = slices.filter((s) => s.value > 0).length > 1 ? 3 : 0;
  const part = (s: Slice, i: number, color: string, dy: number, width: number, r = 74, opacity = 1) => {
    const start = (slices.slice(0, i).reduce((n, x) => n + x.value, 0) / total) * 360, len = Math.max(0.5, (s.value / total) * 360 - gap);
    return s.value > 0 && <circle key={`${i}-${dy}-${r}`} cx="100" cy={100 + dy} r={r} fill="none" stroke={color} strokeWidth={width} opacity={opacity} pathLength={360} strokeDasharray={`${len} 360`} transform={`rotate(${start - 90} 100 ${100 + dy})`} />;
  };
  return (
    <div className="rd-donut"><div className={`rd-ring${dark ? " is-dark" : ""}`} style={{ width: 190, height: 190 }}>
      <svg viewBox="0 0 200 210" aria-hidden="true"><circle cx="100" cy="101" r="74" fill="none" stroke={dark ? "#1c4234" : "#e9efec"} strokeWidth="32" />
        {total > 0 && <>{slices.map((s, i) => part(s, i, shade(s.color, -0.4), 7, 28))}{slices.map((s, i) => part(s, i, s.color, 0, 28))}{slices.map((s, i) => part(s, i, "#ffffff", 0, 3, 83, 0.35))}</>}</svg>
      <div className="rd-ring-in">{children}</div></div>
      <ul className="rd-legend">{slices.map((s) => <li key={s.label}><i className="rd-bead" style={paint(s.color)} aria-hidden="true" /><span><bdi>{s.label}</bdi></span><b>{s.text}</b></li>)}</ul></div>
  );
}
const Track = ({ from = 0, to, style, title }: { from?: number; to: number | null; style: CSSProperties; title: string }) => <div className="rd-track" title={title}>{to !== null && to > 0 && <div className={`rd-tube${from > 0 ? " is-range" : ""}`} style={{ ...style, insetInlineStart: `${from}%`, width: `${Math.max(1.2, to - from)}%` }} />}</div>;
const pct = (n: number, max: number) => (max > 0 ? Math.max(0, Math.min(100, (n / max) * 100)) : 0);

/** Good, fair and poor zones on one scale from zero, with a marker at the measured value. */
export function Zones({ value, max, good: g, poor: p, title }: { value: number | null; max: number; good: number; poor: number; title: string }) {
  const good = pct(g, max), poor = pct(p, max);
  return <div className="rd-zones" title={title}><i className="is-good" style={{ width: `${good}%` }} /><i className="is-fair" style={{ width: `${poor - good}%` }} /><i className="is-poor" style={{ width: `${100 - poor}%` }} />{value !== null && <em style={{ insetInlineStart: `${Math.max(2, Math.min(98, pct(value, max)))}%` }} />}</div>;
}
export function ChartView({ c }: { c: Chart }) {
  switch (c.type) {
    case "gauges": return <ul className="rd-gauges">{c.items.map((g) => <li key={g.label} className="rd-panel"><Ring value={g.value} level={g.level}><b>{g.text}</b></Ring><h3>{g.label}</h3><Status level={g.value === null ? "none" : g.level} text={g.status} /></li>)}</ul>;
    case "donut": return <div className="rd-panel"><Donut slices={c.slices}><b>{c.center}</b><span>{c.centerLabel}</span></Donut></div>;
    case "bars": return <ul className="rd-panel rd-bars">{c.rows.map((r) => <li key={r.label}><div className="rd-bar-top"><span>{r.label}</span><span className="rd-bar-end"><b>{r.text}</b>{r.status && <Status level={r.value === null ? "none" : r.level} text={r.status} />}</span></div><Track to={r.value} style={levelPaint(r.level)} title={`${r.label}: ${r.text}`} /></li>)}</ul>;
    case "ranges": return <ul className="rd-panel rd-bars">{c.rows.map((r) => <li key={r.label}><div className="rd-bar-top"><span>{r.label}</span><b>{r.text}</b></div><Track from={pct(r.low, c.max)} to={pct(r.high, c.max)} style={paint(r.color ?? SERIES[0])} title={`${r.label}: ${r.text}`} /></li>)}</ul>;
    case "meters": return <ul className="rd-meters">{c.rows.map((m) => (
      <li key={m.label} className="rd-panel"><h3>{m.label}</h3><p className="rd-figure">{m.text}</p>
        <Zones {...m} title={`${m.label}: ${m.text}`} />
        <Status level={m.value === null ? "none" : m.level} text={m.status} /><p className="rd-hint">{m.hint}</p></li>))}</ul>;
    case "checks": return <ul className="rd-checks">{c.items.map((x) => <li key={x.label} className="rd-panel"><i className={`rd-gem is-${x.level}`} aria-hidden="true">{LEVEL[x.level].mark}</i><span><strong>{x.label}</strong><small>{x.text}</small></span></li>)}</ul>;
    case "compare": return (
      <div><ul className="rd-legend is-row">{c.series.map((s, i) => <li key={s}><i className="rd-bead" style={paint(SERIES[i]!)} aria-hidden="true" /><span><bdi>{s}</bdi></span></li>)}</ul>
        <div className="rd-compare">{c.groups.map((g) => { const max = g.max ?? Math.max(...g.values.map((v) => v.value ?? 0)); return <section key={g.label} className="rd-panel"><h3>{g.label}</h3>{g.note && <p className="rd-hint">{g.note}</p>}<ul className="rd-bars">{g.values.map((v, i) => <li key={i}><div className="rd-bar-top"><span className="rd-sr"><bdi>{c.series[i]}</bdi></span><b>{v.text}</b></div><Track to={v.value === null ? null : pct(v.value, max)} style={paint(SERIES[i]!)} title={`${c.series[i]}: ${v.text}`} /></li>)}</ul></section>; })}</div></div>);
    case "timeline": { const total = c.rows.reduce((s, r) => s + r.length, 0); return (
      <ol className="rd-panel rd-bars">{c.rows.map((r, i) => { const start = c.rows.slice(0, i).reduce((s, x) => s + x.length, 0); return <li key={i}><div className="rd-bar-top"><span><bdi>{r.label}</bdi></span><b>{r.text}</b></div><Track from={pct(start, total)} to={pct(start + r.length, total)} style={paint(SERIES[0])} title={`${r.label}: ${r.text}`} /></li>; })}</ol>); }
  }
}
export function HeroView({ h }: { h: Hero }) {
  if (h.type === "ring") return <div className="rd-hero-art"><Ring value={h.value} level={h.level} dark size={208}><b>{h.text}</b>{h.unit && <span>{h.unit}</span>}</Ring><p>{h.label}</p><Status level={h.value === null ? "none" : h.level} text={h.status} /></div>;
  if (h.type === "donut") return <div className="rd-hero-art"><Donut slices={h.slices} dark><b>{h.center}</b><span>{h.centerLabel}</span></Donut></div>;
  return <div className="rd-hero-art rd-plaque"><p>{h.label}</p>{h.lines.map((l) => <strong key={l}><bdi>{l}</bdi></strong>)}{h.note && <span>{h.note}</span>}</div>;
}
