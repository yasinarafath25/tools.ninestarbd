import { defineConfig } from "@playwright/test";
const url = "http://localhost:3100";
export default defineConfig({
  testDir: "tests/e2e", fullyParallel: true, workers: 6, retries: 0, timeout: 60_000, expect: { timeout: 15_000 },
  globalSetup: "./tests/e2e/global.ts", reporter: [["list"]], outputDir: "test-results",
  use: { baseURL: url, channel: process.env.CI ? undefined : "chrome", trace: "retain-on-failure", contextOptions: { reducedMotion: "reduce" } },
});
