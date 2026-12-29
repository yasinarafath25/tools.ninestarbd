import { expect, test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { checkPage, savePdf } from "./util";
const L = {
  en: { industry: "Industry", region: "Region", next: "Next", level: "Not at all", na: "Does not apply", show: "See my report", score: "Readiness score", pdf: "Download PDF", edit: "Edit answers" },
  bn: { industry: "ব্যবসার ধরন", region: "অঞ্চল", next: "পরবর্তী", level: "একেবারেই না", na: "প্রযোজ্য নয়", show: "আমার রিপোর্ট দেখুন", score: "প্রস্তুতির স্কোর", pdf: "PDF নামান", edit: "উত্তর বদলান" },
  ar: { industry: "القطاع", region: "المنطقة", next: "التالي", level: "لا ينطبق إطلاقًا", na: "لا ينطبق على نشاطنا", show: "اعرض تقريري", score: "درجة الجاهزية", pdf: "تنزيل PDF", edit: "تعديل الإجابات" },
};
for (const [locale, x] of Object.entries(L)) test(`${locale}: questionnaire to report, PDF and edited version`, async ({ page }) => {
  await page.goto(`/${locale}/tools/business-auditor`); await page.getByRole("button", { name: x.next }).click();
  await expect(page.getByLabel(x.industry)).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel(x.industry).selectOption("retail"); await page.getByLabel(x.region).selectOption("bangladesh"); await page.getByRole("button", { name: x.next }).click();
  for (let d = 0; d < 8; d++) { for (let q = 0; q < 3; q++) await page.getByRole("group").nth(q).getByLabel(d === 3 ? x.na : x.level, { exact: true }).check(); if (d === 0) await checkPage(page); await page.getByRole("button", { name: x.next }).click(); }
  await checkPage(page); await page.getByRole("button", { name: x.show }).click();
  await expect(page).toHaveURL(/\/reports\//); await expect(page.getByRole("heading", { name: x.score })).toBeVisible(); await checkPage(page);
  mkdirSync(".local/pdf", { recursive: true }); writeFileSync(`.local/pdf/business-${locale}.pdf`, await savePdf(page, x.pdf));
  const first = page.url(); await page.getByRole("link", { name: x.edit }).click(); await expect(page.getByLabel(x.industry)).toHaveValue("retail");
  for (let i = 0; i < 9; i++) await page.getByRole("button", { name: x.next }).click(); await page.getByRole("button", { name: x.show }).click(); await expect(page).toHaveURL(/\/reports\//); expect(page.url()).not.toBe(first);
});
