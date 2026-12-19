import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
import preview from "./playwright.preview.config";
import guest from "./playwright.teacher-guest.config";

if (!base.webServer || Array.isArray(base.webServer) || !Array.isArray(preview.testMatch) ||
    typeof guest.testMatch !== "string") throw new Error("Review suite partitions before running legacy QA.");

export default defineConfig({
  ...base,
  testMatch: "*.spec.ts",
  // These cases have dedicated environment guards and separate release gates.
  testIgnore: ["**/live/**", guest.testMatch, ...preview.testMatch],
  webServer: {
    ...base.webServer, timeout: 420_000,
    ...(process.env.LIVESCHOOL_PREBUILT_PREVIEW === "1" ? {command: "npm run start -- --port 3100"} : {}),
  },
  use: { ...base.use, trace: "off", screenshot: "off" },
});
