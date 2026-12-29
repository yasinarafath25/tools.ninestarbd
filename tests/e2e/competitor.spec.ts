import { expect, test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { checkPage, savePdf } from "./util";
const L = { en: { yours: "Your page", other: "Page to compare 1", start: "Compare", table: "Side by side", pdf: "Download PDF" }, bn: { yours: "আপনার পেজ", other: "তুলনার পেজ 1", start: "তুলনা করুন", table: "পাশাপাশি", pdf: "PDF নামান" }, ar: { yours: "صفحتك", other: "صفحة للمقارنة 1", start: "قارن", table: "جنبًا إلى جنب", pdf: "تنزيل PDF" } };
for (const [locale, x] of Object.entries(L)) test(`${locale}: compare to report and PDF`, async ({ page }) => {
  await page.goto(`/${locale}/tools/competitor-analyzer`); await page.locator("#url-0").fill("http://rival.fixture.test"); await page.locator("#url-1").fill("http://good.fixture.test"); await checkPage(page);
  await page.getByRole("button", { name: x.start, exact: true }).click(); await expect(page).toHaveURL(/\/reports\//, { timeout: 140_000 }); await expect(page.getByRole("heading", { name: x.table })).toBeVisible(); await checkPage(page);
  mkdirSync(".local/pdf", { recursive: true }); writeFileSync(`.local/pdf/competitor-${locale}.pdf`, await savePdf(page, x.pdf));
});
test("a duplicate is flagged on its own field", async ({ page }) => {
  await page.goto("/en/tools/competitor-analyzer"); await page.getByLabel("Your page").fill("https://example.com"); await page.getByLabel("Page to compare 1").fill("https://www.example.com/"); await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByText("already in the list")).toBeVisible(); await expect(page.getByLabel("Page to compare 1")).toHaveAttribute("aria-invalid", "true");
});
