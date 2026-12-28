import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const pages = ["", "/tools", "/tools/website-auditor", "/tools/business-auditor", "/tools/cost-calculator", "/tools/competitor-analyzer", "/tools/proposal-generator", "/sign-in", "/contact", "/privacy", "/terms"];
export const noOverflow = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
for (const locale of ["en", "bn", "ar"]) for (const [part, some] of [pages.slice(0, 4), pages.slice(4, 8), pages.slice(8)].entries()) {
  test(`${locale}: pages (${part + 1}/3) are accessible, fit every width and log no errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); }); page.on("pageerror", (e) => errors.push(e.message));
    for (const p of some) {
      await page.goto(`/${locale}${p}`);
      await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
      await expect(page.locator("h1")).toHaveCount(1);
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(axe.violations.map((v) => `${p}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
      for (const width of [360, 768, 1440]) { await page.setViewportSize({ width, height: 900 }); expect(await noOverflow(page), `${p} at ${width}`).toBeLessThanOrEqual(0); }
    }
    expect(errors).toEqual([]);
  });
}
test("language choice persists, and pages declare canonical and alternates", async ({ page }) => {
  await page.goto("/en/tools");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en\/tools$/);
  await expect(page.locator('link[hreflang="ar"]')).toHaveAttribute("href", /\/ar\/tools$/);
  await page.getByLabel("Language").selectOption("bn");
  await expect(page).toHaveURL(/\/bn\/tools$/);
  await page.goto("/"); await expect(page).toHaveURL(/\/bn$/);
});
test("keyboard users can skip to the content", async ({ page }) => {
  await page.goto("/en"); await page.keyboard.press("Tab"); await expect(page.getByText("Skip to content")).toBeFocused();
  await page.keyboard.press("Enter"); await expect(page.locator("main")).toBeFocused();
});
test("sign up, sign out, and a useful message for a wrong password", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.test`;
  await page.goto("/en/sign-in"); await page.getByRole("button", { name: "New here?" }).click();
  await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill("a long password"); await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/en/sign-in"); await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill("not the password"); await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "not right" })).toBeVisible(); await expect(page.getByLabel("Email")).toHaveValue(email);
});
test("security headers and unknown pages", async ({ request }) => {
  const r = await request.get("/en"), csp = r.headers()["content-security-policy"]!;
  expect(csp).toContain("strict-dynamic"); expect(csp).not.toMatch(/script-src[^;]*unsafe/); expect(r.headers()["x-content-type-options"]).toBe("nosniff"); expect(r.headers()["x-powered-by"]).toBeUndefined();
  expect((await request.get("/en/nothing-here")).status()).toBe(404);
});
