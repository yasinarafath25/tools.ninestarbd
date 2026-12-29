import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

const SECURE = { "content-security-policy": "default-src 'self'; frame-ancestors 'none'", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "permissions-policy": "camera=()" };
const page = (head: string, body: string, attrs = 'lang="en"') => `<!doctype html><html ${attrs}><head><meta charset="utf-8">${head}</head><body>${body}</body></html>`;
const goodHead = (host: string) => `<title>Riverside Bakery: fresh bread every day</title><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="Riverside Bakery bakes sourdough, cakes and pastries every morning and delivers across town before breakfast."><link rel="canonical" href="http://${host}/">`;
const ok = (res: ServerResponse, html: string, h: Record<string, string> = {}, status = 200) => { res.writeHead(status, { "content-type": "text/html; charset=utf-8", ...h }).end(html); };
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
type Site = (path: string, res: ServerResponse, host: string, req: IncomingMessage) => void;

export const SITES: Record<string, Site> = {
  good: (p, res, host) => (p === "/robots.txt" ? res.writeHead(200, { "content-type": "text/plain" }).end("User-agent: *\nAllow: /") : p === "/" || /^\/(a|b)$/.test(p)
    ? ok(res, page(goodHead(host), `<main><h1>Riverside Bakery</h1><h2>Today</h2><img src="/p.gif" alt="Loaves on a shelf" width="10" height="10"><p>Fresh bread daily.</p><a href="/a">Bread we bake</a> <a href="/b">Where to find us</a> <a href="/cdn-cgi/l/email-protection#0a1b">[email protected]</a></main>`), SECURE)
    : p === "/p.gif" ? res.writeHead(200, { "content-type": "image/gif" }).end(PIXEL) : ok(res, "missing", {}, 404)),
  rival: (p, res) => (p === "/" || p === "/menu" ? ok(res, page(`<title>Hill Bakery</title><meta name="viewport" content="width=device-width">`, `<h1>Hill Bakery</h1><img src="/x.gif" width="9" height="9"><a href="/menu">Menu</a>`), { "x-content-type-options": "nosniff" }) : p === "/x.gif" ? res.writeHead(200, { "content-type": "image/gif" }).end(PIXEL) : ok(res, "missing", {}, 404)),
  poor: (p, res) => (p === "/" ? ok(res, page("", `<h3>Welcome</h3><img src="/x.gif"><img src="/y.gif" alt=""><a href="/gone">Old page</a><a href="/error">Report</a><a href="/private">Staff</a><a href="mailto:x@y.z">Mail</a>`, ""))
    : p === "/private" ? ok(res, "no", {}, 403) : p === "/error" ? ok(res, "oops", {}, 500) : ok(res, "missing", {}, 404)),
  hop: (p, res) => { if (p === "/") res.writeHead(301, { location: "/next" }).end(); else if (p === "/next") res.writeHead(302, { location: "http://good.fixture.test/" }).end(); else ok(res, "missing", {}, 404); },
  loop: (p, res) => { if (p === "/robots.txt") ok(res, "", {}, 404); else res.writeHead(302, { location: `/?n=${Math.random()}` }).end(); },
  inward: (p, res) => { if (p === "/robots.txt") ok(res, "", {}, 404); else res.writeHead(302, { location: "http://127.0.0.1/" }).end(); },
  metadata: (p, res) => { if (p === "/robots.txt") ok(res, "", {}, 404); else res.writeHead(302, { location: "http://169.254.169.254/latest/meta-data/" }).end(); },
  denied: (p, res) => ok(res, "forbidden", {}, p === "/robots.txt" ? 404 : 403),
  down: (p, res) => ok(res, "error", {}, p === "/robots.txt" ? 404 : 503),
  norobots: (p, res) => { if (p === "/robots.txt") res.writeHead(200, { "content-type": "text/plain" }).end("User-agent: *\nDisallow: /"); else ok(res, "should never be fetched"); },
  slow: (p, res) => { if (p === "/robots.txt") ok(res, "", {}, 404); /* the page itself never answers */ },
  big: (p, res) => { if (p !== "/") { ok(res, "", {}, 404); return; } res.writeHead(200, { "content-type": "text/html" }); res.write(page("<title>Big page</title>", "")); const c = Buffer.alloc(65_536, 97); let n = 0; const go = () => { while (n++ < 64) if (!res.write(c)) { res.once("drain", go); return; } res.end(); }; go(); },
  pdf: (p, res) => { res.writeHead(p === "/" ? 200 : 404, { "content-type": "application/pdf" }).end("%PDF"); },
  hostile: (p, res, host) => (p === "/" ? ok(res, page(`<title>&lt;script&gt;alert(1)&lt;/script&gt;"&gt;&lt;img src=x onerror=alert(1)&gt;</title><meta name="description" content="=cmd|' /C calc'!A0 {t} <b>x</b>">`, `<h1>Hostile</h1><img src="http://127.0.0.1:${process.env.CANARY_PORT ?? 1}/img"><img src="http://169.254.169.254/x"><iframe src="http://localhost:${process.env.CANARY_PORT ?? 1}/frame"></iframe><a href="//127.0.0.1/x">in</a><a href="http://${host}@127.0.0.1/">cred</a>`)) : ok(res, "missing", {}, 404)),
};
export const fixtureHost = (name: string) => `${name}.fixture.test`;
export async function startFixtures() {
  const hits: string[] = [];
  const server = createServer((req, res) => {
    const host = (req.headers.host ?? "").replace(/:\d+$/, ""), path = new URL(req.url ?? "/", "http://x").pathname;
    hits.push(`${req.method} ${host}${path}`);
    const site = SITES[host.replace(/\.fixture\.test$/, "")];
    if (site) site(path, res, host, req); else ok(res, "unknown fixture", {}, 421);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  return { port, hits, map: JSON.stringify(Object.fromEntries(Object.keys(SITES).map((n) => [fixtureHost(n), port]))), stop: () => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()); }) };
}
