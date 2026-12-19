import { defineConfig } from "@playwright/test";

const localKey = "liveschool-teacher-guest-preview";

// Dummy value accepted only by the in-process HTTP fixture on loopback.
const fixtureServerKey = "liveschool-fixture-server-only";

export default defineConfig({
  testDir: "./tests",
  outputDir: "test-results/teacher-guest-browser",
  testMatch: "teacher-guest-preview.spec.ts",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3101", browserName: "chromium" },
  webServer: {
    command: "npm run build:test && npm run start -- --port 3101",
    url: "http://127.0.0.1:3101/teachers/apply",
    timeout: 600_000,
    env: {
      LIVESCHOOL_ENV: "test",
      NEXT_PUBLIC_LIVESCHOOL_ENV: "test",
      LIVESCHOOL_WEB_ORIGIN: "http://127.0.0.1:3101",
      LIVESCHOOL_GOOGLE_AUTH_ENABLED: "true",
      LIVESCHOOL_GOOGLE_ORIGIN: "http://127.0.0.1:3101",
      LIVESCHOOL_SIGNUP_VERIFICATION_SECRET: "local-fixture-only-012345678901234567890",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: localKey,
      NEXT_PUBLIC_LIVESCHOOL_TEST_ALLOWED_PUBLISHABLE_KEY: localKey,
      SUPABASE_SECRET_KEY: fixtureServerKey,
      LIVESCHOOL_TEST_ALLOWED_SECRET_KEY: fixtureServerKey,
      LIVESCHOOL_TEST_ALLOW_SERVICE_ROLE: "1",
      SUPABASE_SERVICE_ROLE_KEY: "",
      SUPABASE_ACCESS_TOKEN: "",
      SUPABASE_DB_PASSWORD: "",
      DATABASE_URL: "",
      POSTGRES_URL: "",
      POSTGRES_PASSWORD: "",
      POSTGRES_USER: "",
      PGPASSWORD: "",
      NEXT_PUBLIC_TEACHER_INTAKE_CAPTCHA_SITE_KEY: "local-preview-site-key",
      TEACHER_INTAKE_CAPTCHA_SECRET: "local-preview-secret",
      TEACHER_INTAKE_CAPTCHA_VERIFY_URL: "",
      TEACHER_INTAKE_CAPTCHA_HOSTNAMES: "",
    },
  },
});
