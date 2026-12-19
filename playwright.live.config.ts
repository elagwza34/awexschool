import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default defineConfig({
  testDir: "./tests/live",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3100",
    browserName: "chromium",
    trace: "off",
    screenshot: "off",
  },
  webServer: {
    command: "npm run build:test && npm run start -- --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    // Includes a full webpack compilation, not just the HTTP server startup.
    timeout: 600_000,
    env: {
      LIVESCHOOL_SIGNUP_VERIFICATION_SECRET: "local-playwright-signup-verification-secret",
      TEACHER_INTAKE_CAPTCHA_SECRET: "",
      NEXT_PUBLIC_TEACHER_INTAKE_CAPTCHA_SITE_KEY: "",
      TEACHER_INTAKE_CAPTCHA_VERIFY_URL: "",
      TEACHER_INTAKE_CAPTCHA_HOSTNAMES: "",
      LIVESCHOOL_TRUSTED_PROXY_SECRET: "local-playwright-proxy-secret",
      LIVESCHOOL_TRUSTED_PROXY_IPS: "10.0.0.1",
      TEACHER_INTAKE_TRUSTED_PROXY_IPS: "",
      LIVESCHOOL_ENV: "test",
      NEXT_PUBLIC_LIVESCHOOL_ENV: "test",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
      NEXT_PUBLIC_LIVESCHOOL_TEST_ALLOWED_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_LIVESCHOOL_TEST_ALLOWED_PUBLISHABLE_KEY ?? "",
      SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY ?? "",
      LIVESCHOOL_TEST_ALLOWED_SECRET_KEY: process.env.LIVESCHOOL_TEST_ALLOWED_SECRET_KEY ?? "",
      LIVESCHOOL_TEST_ALLOW_SERVICE_ROLE: "1",
      SUPABASE_ACCESS_TOKEN: "",
      SUPABASE_DB_PASSWORD: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      DATABASE_URL: "",
      POSTGRES_URL: "",
      POSTGRES_PASSWORD: "",
      POSTGRES_USER: "",
      PGPASSWORD: "",
      LIVESCHOOL_WEB_ORIGIN: "http://127.0.0.1:3100",
      SITE_LOCK_ADMIN_CODE: "local-playwright-owner-code",
      SITE_LOCK_STORE_DIR: mkdtempSync(join(tmpdir(), "liveschool-live-locks-")),
    },
  },
});
