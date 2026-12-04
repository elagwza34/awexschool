import { defineConfig } from "@playwright/test";

const localKey = "liveschool-teacher-guest-preview";

export default defineConfig({
  testDir: "./tests",
  testMatch: "teacher-guest-preview.spec.ts",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3101", browserName: "chromium" },
  webServer: {
    command: "npm run build:test && npm run start -- --port 3101",
    url: "http://127.0.0.1:3101/teachers/apply",
    timeout: 300_000,
    env: {
      LIVESCHOOL_ENV: "test",
      NEXT_PUBLIC_LIVESCHOOL_ENV: "test",
      LIVESCHOOL_WEB_ORIGIN: "http://127.0.0.1:3101",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: localKey,
      NEXT_PUBLIC_LIVESCHOOL_TEST_ALLOWED_PUBLISHABLE_KEY: localKey,
      SUPABASE_SECRET_KEY: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      SUPABASE_ACCESS_TOKEN: "",
      SUPABASE_DB_PASSWORD: "",
      DATABASE_URL: "",
      POSTGRES_URL: "",
      POSTGRES_PASSWORD: "",
      POSTGRES_USER: "",
      PGPASSWORD: "",
      TEACHER_APPLICATION_OTP_SECRET: "local-preview-otp-secret-never-for-production",
      TEACHER_APPLICATION_RESEND_API_KEY: "local-preview-provider-key",
      TEACHER_APPLICATION_OTP_FROM: "LiveSchool <otp@example.test>",
      TEACHER_INTAKE_CAPTCHA_VERIFY_URL: "",
      TEACHER_INTAKE_CAPTCHA_HOSTNAMES: "",
    },
  },
});
