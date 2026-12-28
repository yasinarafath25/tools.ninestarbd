import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const alias = [
  { find: /^@contracts$/, replacement: at("./packages/contracts/index.ts") }, { find: /^@contracts\//, replacement: at("./packages/contracts/") },
  { find: /^@worker\//, replacement: at("./worker/") }, { find: /^@\//, replacement: at("./src/") },
];
export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.{ts,tsx}"], setupFiles: ["tests/setup-env.ts"] } },
      { resolve: { alias }, test: { name: "integration", include: ["tests/integration/**/*.test.ts"], globalSetup: ["tests/integration/global.ts"], setupFiles: ["tests/integration/setup.ts"], testTimeout: 30_000, hookTimeout: 60_000 } },
    ],
  },
});
