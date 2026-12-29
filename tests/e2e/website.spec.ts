import { expect, test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { checkPage, savePdf } from "./util";

const L = { en: { start: "Start the check", findings: "What to improve", pdf: "Download PDF", url: "Web address" }, bn: { start: "পরীক্ষা শুরু করুন", findings: "যা উন্নত করা দরকার", pdf: "PDF নামান", url: "ওয়েব ঠিকানা" }, ar: { start: "ابدأ الفحص", findings: "ما ينبغي تحسينه", pdf: "تنزيل PDF", url: "عنوان الموقع" } };
for (const [locale, x] of Object.entries(L)) test(`${locale}: address to report to PDF`, async ({ page }) => {
  await page.goto(`/${locale}/tools/website-auditor`);
  await page.getByLabel(x.url).fill("http://poor.fixture.test"); await page.getByRole("button", { name: x.start }).click();
  await expect(page).toHaveURL(/\/reports\//, { timeout: 125_000 });
  await expect(page.getByRole("heading", { name: x.findings })).toBeVisible(); await checkPage(page);
  mkdirSync(".local/pdf", { recursive: true }); writeFileSync(`.local/pdf/website-${locale}.pdf`, await savePdf(page, x.pdf));
});
test("a private address is explained inline and the typed value stays", async ({ page }) => {
  await page.goto("/en/tools/website-auditor"); await page.getByLabel("Web address").fill("http://192.168.0.1"); await page.getByRole("button", { name: "Start the check" }).click();
  await expect(page.getByLabel("Web address")).toHaveAttribute("aria-invalid", "true"); await expect(page.getByLabel("Web address")).toHaveValue("http://192.168.0.1"); await checkPage(page);
});
test("a running check can be canceled and started again", async ({ page }) => {
  await page.goto("/en/tools/website-auditor"); await page.getByLabel("Web address").fill("http://slow.fixture.test"); await page.getByRole("button", { name: "Start the check" }).click();
  await page.getByRole("button", { name: "Cancel the check" }).click(); await expect(page.getByText("The check was canceled.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click(); await expect(page.getByLabel("Web address")).toHaveValue("http://slow.fixture.test");
});
test("a site that cannot be opened ends with a reason", async ({ page }) => {
  await page.goto("/en/tools/website-auditor"); await page.getByLabel("Web address").fill("http://norobots.fixture.test"); await page.getByRole("button", { name: "Start the check" }).click();
  await expect(page.getByText("robots.txt asks crawlers")).toBeVisible({ timeout: 125_000 });
});
test("someone without the token cannot open a report", async ({ page }) => { await page.goto("/en/reports/00000000-0000-4000-8000-000000000000"); await expect(page.getByRole("alert").filter({ hasText: "It may have expired" })).toBeVisible(); });
test("an address passed from the main website is filled in but not started", async ({ page }) => { await page.goto("/en/tools/website-auditor?url=https%3A%2F%2Fexample.com"); await expect(page.getByLabel("Web address")).toHaveValue("https://example.com"); await expect(page.getByRole("button", { name: "Start the check" })).toBeVisible(); });
