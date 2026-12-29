import { Parser } from "htmlparser2";

export interface PageFacts {
  title: string; description: string; canonical: string; robots: string; lang: string; viewport: boolean;
  headings: { level: number; text: string }[]; images: { src: string; hasAlt: boolean }[]; links: string[];
}
/** Text from a remote page: control and direction characters removed, whitespace collapsed, length bounded. */
export const clean = (s: string, max = 300) => s.replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

/** Reads facts from markup without running or rendering any of it. */
export function readHtml(html: string): PageFacts {
  const f: PageFacts = { title: "", description: "", canonical: "", robots: "", lang: "", viewport: false, headings: [], images: [], links: [] };
  let inTitle = false, svg = 0, titleSeen = false, heading: { level: number; text: string } | null = null;
  const p = new Parser({
    onopentag(name, a) {
      if (name === "svg") svg++;
      if (name === "html") f.lang = clean(a.lang ?? "", 35);
      else if (name === "title" && !svg && !titleSeen) inTitle = titleSeen = true;
      else if (name === "meta") {
        const n = (a.name ?? "").toLowerCase(), c = a.content ?? "";
        if (n === "description" && !f.description) f.description = clean(c, 1000);
        if (n === "robots" || n === "googlebot") f.robots = clean(`${f.robots} ${c}`.toLowerCase(), 300);
        if (n === "viewport") f.viewport = /width/.test(c);
      } else if (name === "link" && /(^|\s)canonical(\s|$)/i.test(a.rel ?? "") && !f.canonical) f.canonical = clean(a.href ?? "", 2000);
      else if (/^h[1-6]$/.test(name)) { heading = { level: Number(name[1]), text: "" }; if (f.headings.length < 500) f.headings.push(heading); }
      else if (name === "img") { if (heading && a.alt) heading.text += ` ${a.alt}`; if (f.images.length < 2000) f.images.push({ src: clean(a.src ?? a["data-src"] ?? "", 300), hasAlt: "alt" in a || a.role === "presentation" || a["aria-hidden"] === "true" }); }
      else if (name === "a" && a.href && f.links.length < 2000) f.links.push(a.href.trim().slice(0, 2048));
    },
    ontext(t) { if (inTitle) f.title += t; if (heading && heading.text.length < 300) heading.text += t; },
    onclosetag(name) { if (name === "svg") svg--; if (name === "title") inTitle = false; if (/^h[1-6]$/.test(name)) heading = null; },
  }, { decodeEntities: true, lowerCaseTags: true });
  p.write(html); p.end();
  f.title = clean(f.title); f.headings = f.headings.map((h) => ({ level: h.level, text: clean(h.text, 120) }));
  return f;
}
