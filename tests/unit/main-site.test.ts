import { afterEach, expect, it } from "vitest";
import { adminPanel, frameParents, isAdminPage, mainSite, toMain } from "@/lib/main-site";
afterEach(() => { process.env.APP_ENV = "local"; delete process.env.MAIN_SITE_URL; });
it("maps pages to the main website and leaves Arabic here", () => {
  const m = "https://m.example"; for (const [a, b] of [["/en", "/tools"], ["/bn", "/bn/tools"], ["/en/tools", "/tools"], ["/bn/tools/website-auditor", "/bn/tools/website-auditor"], ["/en/reports/x", "/tools/reports/x"], ["/bn/dashboard/proposals/1", "/bn/tools/dashboard/proposals/1"], ["/en/toolshed", "/tools/toolshed"]]) expect(toMain(m, a!)).toBe(m + b);
  for (const p of ["/ar/tools", "/", "/english", "//evil.example/en"]) expect(toMain(m, p)).toBeNull();
});
it("allows framing only by the company website, and by nobody when none is configured", () => { expect(mainSite()).toBeNull(); expect(frameParents()).toEqual([]); process.env.APP_ENV = "production"; expect(frameParents()).toEqual(["https://ninestarbd.com", "https://www.ninestarbd.com"]); process.env.MAIN_SITE_URL = "http://localhost:5199"; expect(frameParents()).toEqual(["http://localhost:5199"]); });
it("lets the admin panel show admin pages only", () => { expect(adminPanel()).toBeNull(); process.env.APP_ENV = "production"; expect(adminPanel()).toBe("https://ninestar-admin.pages.dev"); expect(["/bn/admin", "/en/admin/settings", "/en/administrator", "/en/tools", "/admin"].map(isAdminPage)).toEqual([true, true, false, false, false]); });
