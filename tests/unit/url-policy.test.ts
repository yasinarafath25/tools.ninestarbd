import { describe, expect, it } from "vitest";
import { checkUrl, competitorKey, isPublicIp, normalizeUrl } from "@/lib/security/url-policy";

describe("checkUrl", () => {
  it.each(["https://example.com", "http://example.com:80/a?b=c", "https://example.com:443/", "https://xn--p1ai.com/", "HTTPS://Sub.Example.CO.UK/x#y", "https://বাংলা.com"])("accepts %s", (u) => expect(checkUrl(u).ok).toBe(true));
  it.each([
    ["", "MALFORMED"], ["example.com", "MALFORMED"], ["https://exa mple.com", "MALFORMED"], ["http://example.com\\@127.0.0.1/", "MALFORMED"], ["http://a.com\r\nHost: b", "MALFORMED"], ["https://", "MALFORMED"],
    ["file:///etc/passwd", "SCHEME"], ["ftp://example.com", "SCHEME"], ["javascript:alert(1)", "SCHEME"], ["gopher://example.com", "SCHEME"], ["data:text/html,x", "SCHEME"],
    ["http://user:pw@example.com", "CREDENTIALS"], ["http://user@example.com", "CREDENTIALS"], ["http://@example.com", "CREDENTIALS"],
    ["http://example.com:8080", "PORT"], ["https://example.com:80", "PORT"], ["http://example.com:22", "PORT"],
    ["http://127.0.0.1", "IP_LITERAL"], ["http://8.8.8.8", "IP_LITERAL"], ["http://2130706433", "IP_LITERAL"], ["http://0x7f.1", "IP_LITERAL"], ["http://0177.0.0.1", "IP_LITERAL"], ["http://[::1]", "IP_LITERAL"], ["http://[::ffff:127.0.0.1]", "IP_LITERAL"], ["http://169.254.169.254/latest", "IP_LITERAL"], ["http://127。0。0。1", "IP_LITERAL"],
    ["http://localhost", "HOSTNAME"], ["http://intranet", "HOSTNAME"], ["http://db.internal", "HOSTNAME"], ["http://printer.local", "HOSTNAME"], ["http://good.fixture.test", "HOSTNAME"], ["http://a.localhost", "HOSTNAME"], ["http://example.com.", "HOSTNAME"], ["http://abc.onion", "HOSTNAME"],
  ])("rejects %s as %s", (u, reason) => expect(checkUrl(u)).toEqual({ ok: false, reason }));
  it("normalizes for caching and spots duplicate competitors", () => {
    expect(normalizeUrl(new URL("https://Example.com/a/#x"))).toBe("https://example.com/a");
    expect(competitorKey(new URL("https://www.example.com/"))).toBe(competitorKey(new URL("http://example.com")));
  });
});
describe("isPublicIp", () => {
  it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])("allows %s", (ip) => expect(isPublicIp(ip)).toBe(true));
  it.each(["0.0.0.0", "10.0.0.1", "100.64.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255", "192.0.0.1", "192.0.2.1", "192.168.1.1", "198.18.0.1", "198.51.100.1", "203.0.113.1", "224.0.0.1", "240.0.0.1", "255.255.255.255",
    "::", "::1", "::ffff:8.8.8.8", "::ffff:10.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::", "2001::1", "2001:db8::1", "fc00::1", "fd00:ec2::254", "fe80::1", "ff02::1", "4000::1", "nonsense"])("refuses %s", (ip) => expect(isPublicIp(ip)).toBe(false));
});
