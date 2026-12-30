import { expect, test } from "@playwright/test";
import { checkPage } from "./util";
const L = { en: { save: "Keep for 180 days", saved: "Kept under My work, in this browser.", h: "Report history", s: "Settings" }, bn: { save: "১৮০ দিন রেখে দিন", saved: "এই ব্রাউজারের “আমার কাজ” অংশে রাখা হয়েছে।", h: "রিপোর্টের তালিকা", s: "সেটিংস" }, ar: { save: "احتفظ به 180 يومًا", saved: "تم الحفظ في «أعمالي» في هذا المتصفح.", h: "سجل التقارير", s: "الإعدادات" } };
for (const [locale, x] of Object.entries(L)) test(`${locale}: report, keeping it, history, settings and deleting everything, without an account`, async ({ page }) => {
  page.on("dialog", (d) => d.accept()); await page.goto(`/${locale}/tools/business-auditor`); await page.locator("#industry").selectOption("food"); await page.locator("#region").selectOption("iraq"); for (let i = 0; i < 9; i++) await page.locator(".btn-primary").last().click(); await page.locator(".btn-primary").last().click(); await expect(page).toHaveURL(/\/reports\//);
  await checkPage(page); await page.getByRole("button", { name: x.save }).click(); await expect(page.getByText(x.saved)).toBeVisible(); await expect(page.getByRole("button", { name: x.save })).toHaveCount(0);
  await page.goto(`/${locale}/dashboard/reports`); await expect(page.getByRole("heading", { level: 1, name: x.h })).toBeVisible(); const rows = page.locator("tbody tr"); await expect(rows).toHaveCount(1); await checkPage(page); await rows.getByRole("button").click(); await expect(rows).toHaveCount(0);
  await page.goto(`/${locale}/dashboard/estimates`); await expect(page.locator("h1")).toBeVisible(); await page.goto(`/${locale}/dashboard/settings`); await expect(page.getByRole("heading", { level: 1, name: x.s })).toBeVisible(); await checkPage(page);
  await page.getByRole("checkbox").check(); await page.locator("form .btn-danger").click(); await expect(page).toHaveURL(new RegExp(`/${locale}$`)); expect((await (await page.request.get("/api/v1/me")).json()).data.user).toBeNull();
});
test("private pages are not indexed and the sitemap lists public ones in every language", async ({ page, request }) => {
  for (const p of ["/en/shared", "/en/reports/00000000-0000-4000-8000-000000000000"]) { await page.goto(p); await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/); }
  const map = await (await request.get("/sitemap.xml")).text(); for (const l of ["en", "bn", "ar"]) expect(map).toContain(`/${l}/tools/website-auditor`); expect(map).not.toMatch(/dashboard|admin|shared/); expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /en/dashboard");
});
