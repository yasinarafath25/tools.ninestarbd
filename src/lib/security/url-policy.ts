import ipaddr from "ipaddr.js";

export type UrlRejection = "MALFORMED" | "SCHEME" | "CREDENTIALS" | "PORT" | "IP_LITERAL" | "HOSTNAME";
export type UrlCheck = { ok: true; url: URL } | { ok: false; reason: UrlRejection };
// Special-use names (RFC 6761 and friends) never lead to a public site.
const RESERVED = new Set(["localhost", "local", "internal", "intranet", "lan", "home", "corp", "private", "test", "example", "invalid", "onion", "arpa", "alt"]);

/** Syntax rules only. The address itself is checked again when the worker connects. */
export function checkUrl(input: string, allowHost?: (host: string) => boolean): UrlCheck {
  const raw = input.trim();
  // Control characters and backslashes are read differently by different parsers.
  if (!raw || raw.length > 2048 || /[\u0000-\u0020\u007f\\]/.test(raw)) return { ok: false, reason: "MALFORMED" };
  if (!/^https?:\/\//i.test(raw)) return { ok: false, reason: /^[a-z][a-z0-9+.-]*:/i.test(raw) ? "SCHEME" : "MALFORMED" };
  let url: URL;
  try { url = new URL(raw); } catch { return { ok: false, reason: "MALFORMED" }; }
  if (url.username || url.password || /^https?:\/\/[^/?#]*@/i.test(raw)) return { ok: false, reason: "CREDENTIALS" };
  if (url.port) return { ok: false, reason: "PORT" }; // the parser drops :80 and :443 when they are the default
  const host = url.hostname.toLowerCase();
  // WHATWG parsing already turned 0x7f.1, 2130706433 and similar spellings into dotted form.
  if (host.startsWith("[") || ipaddr.isValid(host)) return { ok: false, reason: "IP_LITERAL" };
  if (!allowHost?.(host)) {
    const labels = host.split(".");
    if (host.endsWith(".") || host.length > 253 || labels.length < 2 || labels.some((l) => !/^[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?$/.test(l)) || RESERVED.has(labels.at(-1)!) || /^\d+$/.test(labels.at(-1)!)) return { ok: false, reason: "HOSTNAME" };
  }
  url.hash = "";
  return { ok: true, url };
}

/** Only globally routable unicast addresses. Everything else, including mapped and transition ranges, is refused. */
export function isPublicIp(ip: string): boolean {
  if (!ipaddr.isValid(ip)) return false;
  const a = ipaddr.parse(ip);
  if (a.range() !== "unicast") return false;
  // For IPv6, only 2000::/3 is allocated for global unicast.
  return a.kind() === "ipv4" || a.match(ipaddr.parse("2000::"), 3);
}

/** Identity used for caching and for spotting duplicate competitors. */
export function normalizeUrl(url: URL): string {
  const u = new URL(url); u.hash = "";
  u.hostname = u.hostname.toLowerCase();
  if (u.pathname !== "/" && u.pathname.endsWith("/")) u.pathname = u.pathname.slice(0, -1);
  return u.toString();
}
export const competitorKey = (url: URL) => normalizeUrl(url).replace(/^https?:\/\/(www\.)?/, "");
