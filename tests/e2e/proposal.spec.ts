import { expect, test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { checkPage, ownSpace, savePdf } from "./util";

test("estimate to proposal to client acceptance", async ({ page, browser }) => {
  page.on("dialog", (d) => d.accept());
  await page.goto("/en/tools/cost-calculator"); await page.getByLabel("Website", { exact: true }).check(); for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Next" }).click(); await page.getByRole("button", { name: "See the estimate" }).click(); await expect(page).toHaveURL(/\/reports\//);
  await page.getByRole("button", { name: "Keep for 180 days" }).click(); await expect(page.getByText("Kept under My work")).toBeVisible();
  await page.goto("/en/tools/proposal-generator"); await page.getByRole("main").getByRole("link", { name: "Open proposals" }).or(page.locator("main .card .btn-primary")).first().click(); await expect(page).toHaveURL(/dashboard\/proposals/); await page.getByRole("button", { name: "Create", exact: true }).click(); await expect(page.getByLabel("Client name")).toHaveAttribute("aria-invalid", "true"); await checkPage(page);
  await page.getByLabel("Proposal title").fill("Bakery website"); await page.getByLabel("Client name").fill("Karim Ahmed"); await page.getByLabel("Template").selectOption({ label: "Website project" }); await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Bakery website" })).toBeVisible(); await page.getByLabel("Prices to use from an estimate").selectOption("high"); await page.getByRole("button", { name: "Import", exact: true }).click(); await expect(page.getByRole("status").filter({ hasText: "Imported" })).toBeVisible();
  await page.getByRole("button", { name: "Add price line" }).click(); await page.getByRole("button", { name: "Save draft" }).click(); await expect(page.getByText("Enter a plain amount")).toBeVisible(); await checkPage(page);
  await page.getByLabel("Item", { exact: true }).last().fill("Training"); await page.getByLabel(/^Unit price/).last().fill("150.50"); await page.getByRole("button", { name: "Save draft" }).click(); await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Preview", exact: true }).click(); await expect(page.getByText("Draft preview. Not published.")).toBeVisible(); await checkPage(page);
  await page.getByRole("button", { name: "Publish this version" }).click(); await expect(page.getByRole("heading", { name: /^Version 1/ })).toBeVisible(); mkdirSync(".local/pdf", { recursive: true }); writeFileSync(".local/pdf/proposal-en.pdf", await savePdf(page, "Download PDF"));
  await page.getByRole("button", { name: "Create share link" }).click(); const link = await page.getByLabel("Share link", { exact: true }).inputValue(); await checkPage(page);
  const guest = await (await browser.newContext({ reducedMotion: "reduce" })).newPage(); await guest.goto(link); await expect(guest.getByRole("heading", { name: "Bakery website" })).toBeVisible(); await expect(guest.getByRole("region", { name: "Price" }).getByText("Training")).toBeVisible(); await expect(guest.getByRole("button", { name: "Accept" })).toBeDisabled(); await checkPage(guest);
  await guest.getByLabel("Your full name").fill("Karim Ahmed"); await guest.getByRole("checkbox").check(); await guest.getByRole("button", { name: "Accept" }).click(); await expect(guest.getByText(/Accepted by Karim Ahmed/)).toBeVisible();
  await page.reload(); await expect(page.getByText(/Accepted by Karim Ahmed/)).toBeVisible(); await page.getByRole("button", { name: "Revoke link" }).click(); await expect(page.getByText("Link revoked")).toBeVisible(); await guest.reload(); await expect(guest.getByText("This link does not work.")).toBeVisible();
});
for (const locale of ["bn", "ar"]) test(`${locale}: editor and proposal PDF`, async ({ page }) => {
  page.on("dialog", (d) => d.accept()); await ownSpace(page, locale); const h = { origin: "http://localhost:3100" }, post = (p: string, data: object) => page.request.post(`/api/v1${p}`, { data, headers: { ...h, "idempotency-key": crypto.randomUUID() } }).then((r) => r.json());
  const c = await post("/clients", { name: locale === "bn" ? "করিম আহমেদ" : "كريم أحمد" }), t = (await (await page.request.get("/api/v1/proposal-templates")).json()).data.items, p = await post("/proposals", { clientId: c.data.id, title: locale === "bn" ? "বেকারির ওয়েবসাইট" : "موقع المخبز", currency: locale === "bn" ? "BDT" : "IQD", templateId: t.at(-1).id });
  await page.goto(`/${locale}/dashboard/proposals/${p.data.id}`); await page.getByRole("button", { name: locale === "bn" ? "মূল্যের লাইন যোগ করুন" : "أضف بند سعر" }).click(); await page.locator("#line-0").fill("X"); await page.locator("#unit-0").fill(locale === "bn" ? "৫০০০০" : "٢٥٠٠"); await checkPage(page);
  await page.getByRole("button", { name: locale === "bn" ? "এই সংস্করণ প্রকাশ করুন" : "انشر هذه النسخة" }).click(); const pdf = await savePdf(page, locale === "bn" ? "PDF নামান" : "تنزيل PDF"); writeFileSync(`.local/pdf/proposal-${locale}.pdf`, pdf);
});
