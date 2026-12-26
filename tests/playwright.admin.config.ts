import { defineConfig } from "@playwright/test";

// The production build must already exist. No live accounts or Supabase connections.
const baseURL = "http://127.0.0.1:31390";
export default defineConfig({
  testDir: ".",
  testMatch: "admin-navigation.spec.ts",
  workers: 1,
  timeout: 90_000,
  outputDir: "../test-results/admin-navigation",
  use: { baseURL, browserName: "chromium" },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 31390",
    cwd: "..",
    url: baseURL + "/login",
    reuseExistingServer: false,
    timeout: 90_000,
    env: {
      LIVESCHOOL_WEB_ORIGIN: baseURL,
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:31391",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake",
      SUPABASE_SECRET_KEY: "fake",
      SITE_LOCK_STORE_DIR: process.cwd() + "/.next/qa-admin-navigation",
    },
  },
});
