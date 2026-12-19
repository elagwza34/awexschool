import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import test from "node:test";

registerHooks({ resolve(name, context, next) {
  if (name === "server-only") return { shortCircuit: true, url: "data:text/javascript,export {}" };
  return next(name, context);
} });
const { googleConfig } = await import("../../src/features/auth/google-config.ts");

test("Google uses its registered HTTPS origin even behind a loopback proxy", () => {
  const previous = process.env;
  try {
    process.env = {
      LIVESCHOOL_GOOGLE_AUTH_ENABLED: "true",
      LIVESCHOOL_SIGNUP_VERIFICATION_SECRET: "x".repeat(32),
      LIVESCHOOL_WEB_ORIGIN: "http://127.0.0.1:3000",
      LIVESCHOOL_GOOGLE_ORIGIN: "https://school.example",
    };
    assert.equal(googleConfig().origin, "https://school.example");
    assert.equal(googleConfig().terms, "https://school.example/terms");
    assert.equal(googleConfig().privacy, "https://school.example/privacy");
    process.env.LIVESCHOOL_GOOGLE_ORIGIN = "http://school.example";
    assert.equal(googleConfig(), null);
    delete process.env.LIVESCHOOL_GOOGLE_ORIGIN;
    assert.equal(googleConfig().origin, "http://127.0.0.1:3000");
    process.env.LIVESCHOOL_GOOGLE_AUTH_ENABLED = "false";
    assert.equal(googleConfig(), null);
  } finally {
    process.env = previous;
  }
});

test("only the LiveSchool production project defaults to Google with the registered public origin", () => {
  const previous = process.env;
  try {
    process.env = {
      NODE_ENV: "production",
      NEXT_PUBLIC_SUPABASE_URL: "https://ttldhvtrhsaiqxddcdwa.supabase.co/",
      SUPABASE_SECRET_KEY: "x".repeat(40),
      LIVESCHOOL_WEB_ORIGIN: "http://127.0.0.1:3000",
    };
    assert.equal(googleConfig().origin, "https://liveschool.awexen.com");
    process.env.LIVESCHOOL_GOOGLE_AUTH_ENABLED = "false";
    assert.equal(googleConfig(), null);
    delete process.env.LIVESCHOOL_GOOGLE_AUTH_ENABLED;
    process.env.NODE_ENV = "development";
    assert.equal(googleConfig(), null);
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    assert.equal(googleConfig(), null);
  } finally {
    process.env = previous;
  }
});
