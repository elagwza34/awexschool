import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const state = {};
globalThis.__applicantSignup = state;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/features/auth/registration") return {
      url: new URL("../../src/features/auth/registration.ts", import.meta.url).href, shortCircuit: true,
    };
    if (specifier === "@/features/auth/signup-verification") return {
      url: "data:text/javascript,export async function signupDelivery(){return {allowed:true,retryAt:Date.now()+60000}}; export async function writeSignupVerification(email,deadline,applicant){globalThis.__applicantSignup.cookie=applicant;globalThis.__applicantSignup.verificationEmail=email}",
      shortCircuit: true,
    };
    if (specifier === "next/navigation") return {
      url: "data:text/javascript,export function redirect(path){throw new Error('redirect:'+path)}", shortCircuit: true,
    };
    if (specifier === "./teacher-intake-security") return {
      url: "data:text/javascript,export async function verifyTeacherCaptcha(){throw Error('Signup must not call CAPTCHA')}",
      shortCircuit: true,
    };
    if (specifier === "@/lib/supabase/server") return {
      url: `data:text/javascript,
        const state = globalThis.__applicantSignup;
        export function authConfig(){return {url:"http://127.0.0.1:54321",key:"local-fixture"}}
        export function ownerClient(){return {async rpc(name,params){state.calls.push([name,params]);return {data:state.admitted}}}}
        export async function sessionClient(){return {auth:{async signUp(input){state.calls.push(["signUp",input]);return {error:state.signupError}}}}}`,
      shortCircuit: true,
    };
    return next(specifier, context);
  },
});

const { signUpTeacherApplicant } = await import("../../src/features/teachers/teacher-applicant-signup.ts");
const originalOrigin = process.env.LIVESCHOOL_WEB_ORIGIN;
const originalFetch = globalThis.fetch;
test.beforeEach(() => {
  Object.assign(state, { calls: [], admitted: true, cookie: false, verificationEmail: undefined, autoconfirm: false, signupError: null });
  process.env.LIVESCHOOL_WEB_ORIGIN = "http://127.0.0.1:3100";
  globalThis.fetch = async () => Response.json({ mailer_autoconfirm: state.autoconfirm });
});
test.afterEach(() => {
  if (originalOrigin === undefined) delete process.env.LIVESCHOOL_WEB_ORIGIN;
  else process.env.LIVESCHOOL_WEB_ORIGIN = originalOrigin;
  globalThis.fetch = originalFetch;
});

function form() {
  const data = new FormData();
  data.set("email", "Applicant@Example.Test");
  data.set("name", "Test Applicant");
  data.set("password", "test-only-secure-password");
  data.set("confirmPassword", "test-only-secure-password");
  return data;
}

test("admitted signup uses Supabase signup and the existing callback without exposing account existence", async () => {
  for (const signupError of [null, { code: "user_already_exists" }]) {
    state.calls = [];
    state.signupError = signupError;
    await assert.rejects(signUpTeacherApplicant("", form()), /redirect:\/register\?message=confirm/);
    const [[reservation, admission], [signup, input]] = state.calls;
    assert.equal(reservation, "reserve_teacher_applicant_signup");
    assert.equal(admission.p_email, "applicant@example.test");
    assert.match(admission.p_digest, /^[a-f0-9]{64}$/);
    assert.equal(signup, "signUp");
    assert.equal(input.options.emailRedirectTo, "http://127.0.0.1:3100/account/callback");
    assert.equal(input.options.data.account_kind, "teacher_applicant");
    assert.equal(input.options.data.teacher_applicant_admission === admission.p_digest, false);
    assert.equal(state.cookie, true);
    assert.equal(state.verificationEmail, "applicant@example.test");
  }
});

test("provider failures never start confirmation or expose the provider message", async () => {
  for (const [status, code, expected] of [
    [429, "over_email_send_rate_limit", /انتظر/],
    [500, "unexpected_failure", /تعذّر/],
    [400, "email_address_invalid", /تعذّر/],
  ]) {
    state.signupError = { status, code, message: "private-provider-details" };
    const result = await signUpTeacherApplicant("", form());
    assert.match(result, expected);
    assert.doesNotMatch(result, /private-provider-details/);
    assert.equal(state.cookie, false);
    assert.equal(state.verificationEmail, undefined);
  }
});

test("auto-confirmation and denied signup admission prevent Auth signup", async () => {
  state.autoconfirm = true;
  await signUpTeacherApplicant("", form());
  assert.deepEqual(state.calls.map(([name]) => name), ["reserve_teacher_applicant_signup"]);
  state.calls = [];
  state.autoconfirm = false;
  state.admitted = false;
  let providerCalls = 0;
  globalThis.fetch = async () => {
    providerCalls += 1;
    return Response.json({ mailer_autoconfirm: false });
  };
  await signUpTeacherApplicant("", form());
  assert.equal(state.calls.length, 1);
  assert.equal(state.calls[0][0], "reserve_teacher_applicant_signup");
  assert.equal(providerCalls, 0);
  assert.equal(state.cookie, false);
});
