import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("apply page offers applicant signup to guests and uses confirmed account email for submission", () => {
  const page = read("src/app/(public)/teachers/apply/page.tsx");
  assert.match(page, /sessionClient\(\)/);
  assert.match(page, /readTeacherSessionAccount/);
  assert.match(page, /role === "student" \|\| role === "parent"/);
  assert.doesNotMatch(page, /Captcha|captcha/);
  assert.match(page, /TeacherApplicantSignupForm/);
  assert.match(page, /readTeacherSessionAccount\(client, true\)/);
  assert.doesNotMatch(page, /name="email"/);
});

test("legacy tracking links redirect without forwarding an application reference", () => {
  const page = read("src/app/(public)/teachers/track/page.tsx");
  assert.match(page, /redirect\("\/account\/teacher"\)/);
  assert.doesNotMatch(page,/LiveTrackingForm|searchParams/);
  assert.doesNotMatch(page, /ownerClient|from\("teacher_applications"\)|\.select\("status"\)/);
});

test("signup and application omit CAPTCHA while tracking retains its token", () => {
  const apply = read("src/features/teachers/live-application-form.tsx");
  const trackPath = "src/features/teachers/live-tracking-form.tsx";
  assert.equal(existsSync(new URL(`../../${trackPath}`, import.meta.url)), true);
  const track = read(trackPath);
  const captcha = read("src/features/teachers/teacher-captcha.tsx");
  const signup = read("src/features/teachers/teacher-applicant-signup-form.tsx");
  assert.doesNotMatch(apply + signup, /Captcha|captcha/);
  assert.match(track, /TeacherCaptcha/);
  assert.doesNotMatch(track, /name="captcha"|captchaVerified/);
  assert.match(captcha, /name="captchaToken"/);
  assert.match(captcha, /challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/);
  assert.match(captcha, /"expired-callback": clearToken/);
  assert.match(captcha, /wasPending\.current && !pending/);
  assert.match(captcha, /turnstile\.reset\(widget\.current\)/);
  assert.match(track, /trackTeacherApplication/);
});
