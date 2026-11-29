import { defineConfig } from "@playwright/test";
import { acceptanceOrigin } from "./scripts/read-only-acceptance.mjs";

export default defineConfig({
  testDir: "./tests/acceptance",
  testMatch: "**/*.acceptance.ts",
  outputDir: "test-results/readonly-acceptance",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: acceptanceOrigin(process.env.LIVESCHOOL_QA_ORIGIN),
    browserName: "chromium",
    javaScriptEnabled: false,
    serviceWorkers: "block",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
});
