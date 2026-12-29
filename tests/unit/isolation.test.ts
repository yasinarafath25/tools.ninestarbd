import { expect, it } from "vitest";
import { isolationFlags, probeIsolation } from "@worker/scan/browser";
it.concurrent("a real browser cannot reach local servers around the proxy", { timeout: 40_000 }, async () => { expect(await probeIsolation()).toBe(true); });
it.concurrent("the probe notices a browser that can bypass the proxy", { timeout: 40_000 }, async () => {
  expect(await probeIsolation((p) => isolationFlags(p).filter((f) => !f.startsWith("--proxy-bypass-list") && !f.startsWith("--host-resolver-rules")))).toBe(false);
});
