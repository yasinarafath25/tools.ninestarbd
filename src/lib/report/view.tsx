import { ChartView, HeroView } from "./charts";
import { FindingArt } from "./finding-art";
import type { Block, Cell, ReportDoc } from "./types";

const Td = ({ c }: { c: Cell }) => <td className={c.na ? "is-na" : c.best ? "is-best num" : "num"}><bdi>{c.text}</bdi></td>;
export function BlockView({ b }: { b: Block }) {
  switch (b.type) {
    case "chart": return <ChartView c={b.chart} />;
    case "text": return <p>{b.text}</p>;
    case "list": return <ul className="rd-panel rd-list">{b.items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
    case "stats": return <dl className="rd-stats">{b.items.map((s) => <div key={s.label} className={`rd-stat${s.na ? " is-na" : ""}`}><dt><span>{s.label}</span></dt><dd><b>{s.value}</b></dd></div>)}</dl>;
    case "items": return <div className={b.items.some((x) => x.art) ? "rd-findings" : undefined}>{b.items.map((x, i) => (
      <article key={i} className={`rd-item${x.art ? " has-art" : ""}${x.tag ? ` tone-${x.tag.tone}` : ""}`}>{x.art && <FindingArt art={x.art} />}<div className="rd-item-text"><div className="rd-item-top"><h3><bdi>{x.title}</bdi></h3>{x.tag && <span className={`rd-tag rd-${x.tag.tone}`}>{x.tag.label}</span>}</div>
        {x.body && <p>{x.body}</p>}{x.action && <p className="rd-do"><span className="rd-action">{x.action.label}: </span>{x.action.text}</p>}
        {!!x.evidence?.lines.length && <div className="rd-evidence"><p>{x.evidence.label}</p><ul>{x.evidence.lines.map((l, j) => <li key={j}><bdi>{l}</bdi></li>)}</ul></div>}</div></article>))}</div>;
    case "table": return (
      <div className="rd-scroll rd-panel" tabIndex={0} role="region" aria-label={b.caption}><table>
        <thead><tr>{b.head.map((h, i) => <th key={i} scope="col"><bdi>{h}</bdi></th>)}</tr></thead>
        <tbody>{b.rows.map((r, i) => <tr key={i}><th scope="row"><bdi>{r.header}</bdi></th>{r.cells.map((c, j) => <Td key={j} c={c} />)}</tr>)}</tbody>
        {b.foot && <tfoot>{b.foot.map((r, i) => <tr key={i}><th scope="row">{r.header}</th>{r.cells.map((c, j) => <Td key={j} c={c} />)}</tr>)}</tfoot>}</table></div>);
  }
}
/** Pure markup: everything from remote pages arrives as text and is escaped by React. */
export function ReportView({ doc }: { doc: ReportDoc }) {
  return (
    <div className="rd">
      <header className="rd-head"><div className="rd-head-text"><p className="rd-brand">{doc.brand}</p><h1><bdi>{doc.title}</bdi></h1><dl className="rd-meta">{doc.meta.map(([k, v]) => <div key={k}><dt>{k}</dt><dd><bdi>{v}</bdi></dd></div>)}</dl></div>{doc.hero && <HeroView h={doc.hero} />}</header>
      {doc.notices.map((n) => <p key={n} className="rd-notice">{n}</p>)}
      {doc.sections.map((s) => <section key={s.title}><h2>{s.title}</h2>{s.blocks.map((b, i) => <BlockView key={i} b={b} />)}</section>)}
    </div>
  );
}
