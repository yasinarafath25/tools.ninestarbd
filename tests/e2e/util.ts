import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
export async function checkPage(page: Page) {
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
  const size = page.viewportSize()!;
  for (const width of [360, 768, 1440]) { await page.setViewportSize({ width, height: 900 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `overflow at ${width}`).toBeLessThanOrEqual(0); }
  await page.setViewportSize(size);
}
/** Opens the private area the way a visitor does and returns the id behind it. Nothing is typed. */
export const ownSpace = async (page: Page, locale = "en"): Promise<string> => {
  await page.goto(`/${locale}/dashboard`); await expect(page.locator("h1")).toBeVisible();
  return (await (await page.request.get("/api/v1/me")).json()).data.user.id;
};
/** Clicks the PDF button and returns the downloaded bytes. */
export async function savePdf(page: Page, name: RegExp | string) {
  const [d] = await Promise.all([page.waitForEvent("download", { timeout: 90_000 }), page.getByRole("button", { name }).click()]);
  const chunks: Buffer[] = []; for await (const c of await d.createReadStream()) chunks.push(c as Buffer);
  const pdf = Buffer.concat(chunks); expect(pdf.subarray(0, 5).toString()).toBe("%PDF-"); return pdf;
}
