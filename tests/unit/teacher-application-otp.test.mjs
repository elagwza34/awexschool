import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (specifier === "next/headers") return {
      url: "data:text/javascript,export async function cookies() { return globalThis.__teacherOtpJar; }",
      shortCircuit: true,
    };
    return next(specifier, context);
  },
});

const otp = await import("../../src/features/teachers/teacher-application-otp.ts");

test("OTP digest is keyed and bound to the challenge, including leading zeroes", () => {
  const { code, digest } = otp.createTeacherOtp("fixture-secret", "fixture-challenge");
  assert.match(code, /^\d{6}$/);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(otp.teacherOtpDigest("fixture-secret", "fixture-challenge", code), digest);
  assert.notEqual(otp.teacherOtpDigest("fixture-secret", "other-challenge", code), digest);
  assert.notEqual(otp.teacherOtpDigest("different-secret", "fixture-challenge", code), digest);
});

test("challenge cookie is HTTP-only and accepts only opaque UUIDs", async () => {
  let value;
  globalThis.__teacherOtpJar = {
    get: () => ({ value }),
    set: (_name, next, options) => {
      assert.equal(options.httpOnly, true);
      assert.equal(options.sameSite, "lax");
      assert.equal(options.maxAge, 1200);
      value = next;
    },
    delete: () => { value = undefined; },
  };
  value = "invalid";
  assert.equal(await otp.readTeacherOtpChallenge(), null);
  const id = "11111111-1111-4111-8111-111111111111";
  await otp.rememberTeacherOtpChallenge(id);
  assert.equal(await otp.readTeacherOtpChallenge(), id);
  await otp.clearTeacherOtpChallenge();
  assert.equal(await otp.readTeacherOtpChallenge(), null);
});

test("delivery targets the selected email only and reports provider failures", async (context) => {
  const config = { secret: "unused", apiKey: "fixture-key", from: "otp@example.test" };
  const provider = context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers["Idempotency-Key"], "delivery-id");
    assert.deepEqual(JSON.parse(options.body).to, ["guest@example.test"]);
    assert.match(JSON.parse(options.body).text, /012345/);
    return new Response(null, { status: 202 });
  });
  assert.equal(await otp.sendTeacherOtp(config, "guest@example.test", "012345", "delivery-id"), true);
  provider.mock.mockImplementation(async () => new Response(null, { status: 429 }));
  assert.equal(await otp.sendTeacherOtp(config, "guest@example.test", "012345", "delivery-id"), false);
});
