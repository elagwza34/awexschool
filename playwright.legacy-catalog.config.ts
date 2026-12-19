import { defineConfig } from "@playwright/test";
import guest from "./playwright.teacher-guest.config";

if (!guest.webServer || Array.isArray(guest.webServer)) throw Error("Expected isolated preview server");
export default defineConfig({
  ...guest,
  testMatch: "reference-home.spec.ts",
  webServer: {
    ...guest.webServer, timeout: 420_000,
    ...(process.env.LIVESCHOOL_PREBUILT_CATALOG === "1" ? { command: "npm run start -- --port 3101" } : {}),
  },
});
