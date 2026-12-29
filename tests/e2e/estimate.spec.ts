import { expect, test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { checkPage, savePdf } from "./util";
const L = { en: { next: "Next", type: "Custom software", feature: "Point of sale", dep: "Stock management", see: "See the estimate", total: "Estimated total", pdf: "Download PDF" }, bn: { next: "পরবর্তী", type: "কাস্টম সফটওয়্যার", feature: "বিক্রয়কেন্দ্র (POS)", dep: "মজুত ব্যবস্থাপনা", see: "হিসাব দেখুন", total: "মোট আনুমানিক খরচ", pdf: "PDF নামান" }, ar: { next: "التالي", type: "برنامج مخصص", feature: "نقاط البيع", dep: "إدارة المخزون", see: "اعرض التقدير", total: "الإجمالي التقديري", pdf: "تنزيل PDF" } };
for (const [locale, x] of Object.entries(L)) test(`${locale}: choices to estimate and PDF`, async ({ page }) => {
  await page.goto(`/${locale}/tools/cost-calculator`); await page.getByLabel(x.type, { exact: true }).check(); await page.getByRole("button", { name: x.next }).click();
  await page.getByLabel(x.feature, { exact: true }).check(); await expect(page.getByLabel(x.dep, { exact: true })).toBeChecked(); await checkPage(page); await page.getByRole("button", { name: x.next }).click();
  await checkPage(page); await page.getByRole("button", { name: x.next }).click(); await checkPage(page); await page.getByRole("button", { name: x.see }).click();
  await expect(page).toHaveURL(/\/reports\//); await expect(page.locator(".rd-plaque").getByText(x.total)).toBeVisible(); await checkPage(page);
  mkdirSync(".local/pdf", { recursive: true }); writeFileSync(`.local/pdf/estimate-${locale}.pdf`, await savePdf(page, x.pdf));
});
test("removing a feature removes what depends on it, and an app needs a phone platform", async ({ page }) => {
  await page.goto("/en/tools/cost-calculator"); await page.getByLabel("Mobile app").check(); await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Stock management").check(); await page.getByLabel("User accounts").uncheck(); await expect(page.getByLabel("Stock management")).not.toBeChecked(); await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Android").uncheck(); await page.getByRole("button", { name: "Next" }).click(); await expect(page.getByText("A mobile app needs Android or iOS.")).toBeVisible();
});
