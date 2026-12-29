/* eslint-disable @next/next/no-head-element -- printed document, not a Next.js page */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { launch, type Browser } from "puppeteer-core";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Locale } from "@contracts";
import { chromePath } from "../scan/browser";

const require = createRequire(import.meta.url);
const face = (family: string, pkg: string, file: string, range: string) => `@font-face{font-family:"${family}";font-weight:100 900;src:url(data:font/woff2;base64,${readFileSync(path.join(path.dirname(require.resolve(`${pkg}/package.json`)), "files", file)).toString("base64")}) format("woff2");unicode-range:${range}}`;
let css: string | undefined;
const styles = () => (css ??= [
  face("NST", "@fontsource-variable/inter", "inter-latin-wght-normal.woff2", "U+0000-00FF,U+2000-206F,U+20AC,U+2122"), face("NST", "@fontsource-variable/inter", "inter-latin-ext-wght-normal.woff2", "U+0100-02FF"),
  face("NST", "@fontsource-variable/noto-sans-bengali", "noto-sans-bengali-bengali-wght-normal.woff2", "U+0964-0965,U+0980-09FF,U+200C-200D,U+25CC"),
  face("NST", "@fontsource-variable/noto-sans-arabic", "noto-sans-arabic-arabic-wght-normal.woff2", "U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF"),
  readFileSync(path.resolve("src/app/report.css"), "utf8"),
  `body{margin:0;font:10.5pt/1.55 "NST",sans-serif;background:#fff} html:lang(bn) body,html:lang(ar) body{line-height:1.75} *{box-sizing:border-box} dl,dd{margin:0} .rd h1,.rd h2,.rd h3{line-height:1.35} .rd-stats{grid-template-columns:repeat(4,1fr)}`,
].join("\n"));

let browser: Promise<Browser> | undefined;
const getBrowser = () => (browser ??= launch({ executablePath: chromePath(), headless: true, args: ["--disable-extensions", "--host-resolver-rules=MAP * ~NOTFOUND", "--proxy-server=http://127.0.0.1:9", "--proxy-bypass-list=<-loopback>"] }).then((b) => { b.once("disconnected", () => { browser = undefined; }); return b; }, (e) => { browser = undefined; throw e; }));
export const closePdfBrowser = async () => { await (await browser?.catch(() => undefined))?.close(); };

/** Prints trusted markup in a browser with no network and no scripts. Tagged for screen readers. */
export async function renderPdf(node: ReactElement, o: { locale: Locale; title: string }): Promise<Uint8Array> {
  const html = "<!doctype html>" + renderToStaticMarkup(<html lang={o.locale} dir={o.locale === "ar" ? "rtl" : "ltr"}><head><meta charSet="utf-8" /><title>{o.title}</title><style dangerouslySetInnerHTML={{ __html: styles() }} /></head><body>{node}</body></html>);
  const page = await (await getBrowser()).newPage();
  try {
    await page.setJavaScriptEnabled(false);
    await page.setContent(html, { waitUntil: "load", timeout: 20_000 });
    await page.evaluateHandle("document.fonts.ready").catch(() => undefined);
    return await page.pdf({ format: "A4", printBackground: true, tagged: true, outline: true, timeout: 30_000, margin: { top: "16mm", bottom: "18mm", left: "15mm", right: "15mm" }, displayHeaderFooter: true, headerTemplate: "<span></span>",
      footerTemplate: `<div style="font:8px sans-serif;color:#66574b;width:100%;padding:0 15mm;display:flex;justify-content:space-between"><span>Nine Star Technologies</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>` });
  } finally { await page.close().catch(() => undefined); }
}
