import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import pg from "pg";
import { checkPage, signUp } from "./util";

test("a consultation request reaches staff, who manage it and the prices", async ({ page, browser }) => {
  page.on("dialog", (d) => d.accept()); const who = `Visitor ${Date.now()}`, guest = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await guest.goto("/en/tools/cost-calculator"); await guest.getByLabel("Website", { exact: true }).check(); for (let i = 0; i < 3; i++) await guest.getByRole("button", { name: "Next" }).click(); await guest.getByRole("button", { name: "See the estimate" }).click(); await expect(guest).toHaveURL(/\/reports\//); await guest.getByRole("link", { name: "Ask for a consultation" }).click();
  await guest.getByLabel("Your name").fill(who); await guest.getByLabel("Email").fill("visitor@example.test"); await guest.getByRole("button", { name: "Send request" }).click(); await expect(guest.getByText("Tick the box so we may contact you.")).toBeVisible(); await expect(guest.getByLabel("Your name")).toHaveValue(who); await checkPage(guest);
  await guest.getByLabel(/Attach my report/).check(); await guest.getByLabel(/I agree that/).check(); await guest.getByRole("button", { name: "Send request" }).click(); await expect(guest.getByText("Your request reached our team.")).toBeVisible();
  const email = await signUp(page); await page.goto("/en/admin"); await expect(page.getByText("does not have access")).toBeVisible();
  const db = new pg.Client({ connectionString: JSON.parse(readFileSync(".local/e2e.json", "utf8")).admin }); await db.connect(); await db.query("insert into staff_members (user_id, role) select id, 'admin' from auth.users where email=$1", [email]); await db.end();
  await page.goto("/en/admin"); const row = page.getByRole("listitem").filter({ hasText: who }); await expect(row).toBeVisible(); await row.getByLabel("Stage").selectOption("QUALIFIED"); await expect(row.getByLabel("Stage")).toHaveValue("QUALIFIED"); await row.getByRole("button", { name: "Notes" }).click(); await row.getByRole("textbox", { name: "Add note" }).fill("Call on Sunday"); await row.getByRole("button", { name: "Add note" }).click(); await expect(row.getByText("Call on Sunday")).toBeVisible();
  await row.getByRole("button", { name: "Open attached report" }).click(); await expect(row.getByRole("heading", { name: "Software cost estimate" })).toBeVisible(); await checkPage(page);
  for (const [path, title] of [["rate-cards", "Rate cards"], ["business-rules", "Rules"], ["templates", "Templates"], ["jobs", "Job health"], ["metrics", "Usage"]]) { await page.goto(`/en/admin/${path}`); await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible(); await checkPage(page); }
  await page.goto("/en/admin/rate-cards"); await page.getByLabel("Version name").first().fill(`e2e-${Date.now()}`); await page.getByRole("button", { name: "New draft from this version" }).first().click(); const low = page.getByLabel("Contact forms, low"); await low.fill("4"); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByLabel("Contact forms, low").first()).toHaveValue("4"); await checkPage(page);
});
for (const locale of ["bn", "ar"]) test(`${locale}: admin pages are readable and accessible`, async ({ page }) => {
  const email = await signUp(page, locale), db = new pg.Client({ connectionString: JSON.parse(readFileSync(".local/e2e.json", "utf8")).admin }); await db.connect(); await db.query("insert into staff_members (user_id, role) select id, 'admin' from auth.users where email=$1", [email]); await db.end();
  for (const p of ["", "/rate-cards", "/metrics"]) { await page.goto(`/${locale}/admin${p}`); await expect(page.locator("h1")).toBeVisible(); await checkPage(page); }
});
