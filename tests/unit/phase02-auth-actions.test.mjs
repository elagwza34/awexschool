import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";

const state = {};
globalThis.__phase02AuthState = state;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/security/site-access") return {
      url: new URL("../../src/lib/security/site-access.ts", import.meta.url).href, shortCircuit: true,
    };
    if (specifier === "next/navigation") {
      return {
        url: `data:text/javascript,
          export function redirect(location) {
            const error = new Error('redirect');
            error.name = 'Phase02Redirect';
            error.location = location;
            throw error;
          }
        `,
        shortCircuit: true,
      };
    }
    if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true };
    if (specifier === "next/headers") {
      return {
        url: `data:text/javascript,export async function cookies() {
          const jar = globalThis.__phase02AuthState.cookies;
          return { has: name => jar.has(name), get: name => jar.has(name) ? { value: jar.get(name) } : undefined,
            set: (name, value) => jar.set(name, value), delete: name => jar.delete(name) };
        }`,
        shortCircuit: true,
      };
    }
    if (specifier === "@supabase/supabase-js") {
      return {
        url: "data:text/javascript,export function createClient() { return globalThis.__phase02AuthState.recoveryClient; }",
        shortCircuit: true,
      };
    }
    if (specifier === "@/lib/supabase/server") {
      return {
        url: `data:text/javascript,
          export function authConfig() { return globalThis.__phase02AuthState.authConfig; }
          export async function sessionClient() { return globalThis.__phase02AuthState.sessionClient; }
          export function ownerClient() {
            globalThis.__phase02AuthState.ownerClientCalls += 1;
            return globalThis.__phase02AuthState.admin;
          }
          export async function getAccount() { return globalThis.__phase02AuthState.account; }
        `,
        shortCircuit: true,
      };
    }
    if (specifier === "@/shared/utils/mutation-result") {
      return {
        url: "data:text/javascript,export function mutationOutcome(result) { return result.error || !result.data ? 'failed' : 'saved'; }",
        shortCircuit: true,
      };
    }
    if (specifier.startsWith("./") && !specifier.endsWith(".ts")) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const { addUser, removeUser, resendSignupCode, resetPassword, saveSocialLinks, signIn, signOut, signUp, verifySignupCode } = await import("../../src/features/auth/account-actions.ts");
const { writeSignupVerification, readSignupVerification, signupDelivery } = await import("../../src/features/auth/signup-verification.ts");
const previousOwnerEmail = process.env.LIVESCHOOL_OWNER_EMAIL;
const previousOwnerId = process.env.LIVESCHOOL_OWNER_AUTH_UID;
const previousFetch = globalThis.fetch;

function form(values = {}) {
  const result = new FormData();
  for (const [key, value] of Object.entries(values)) result.set(key, value);
  return result;
}

async function redirected(action, values) {
  try {
    await action(form(values));
  } catch (error) {
    if (error?.name === "Phase02Redirect") return error.location;
    throw error;
  }
  assert.fail("expected a redirect");
}

function ownerAdmin() {
  const calls = [];
  state.admin = {
    calls,
    auth: {
      admin: {
        async createUser(input) {
          calls.push(["createUser", input]);
          return { data: { user: { id: "22222222-2222-4222-8222-222222222222" } }, error: null };
        },
        async deleteUser(id) {
          calls.push(["deleteUser", id]);
          return { error: null };
        },
      },
    },
    async rpc(name, args) {
      calls.push(["rpc", name, args]);
      return { data: true, error: null };
    },
  };
  return state.admin;
}

const previousStore = process.env.SITE_LOCK_STORE_DIR;
test.beforeEach(t => {
  mkdirSync(join(process.cwd(), "test-results"), { recursive: true });
  const store = mkdtempSync(join(process.cwd(), "test-results", "signup-delivery-"));
  process.env.SITE_LOCK_STORE_DIR = store;
  t.after(() => {
    if (previousStore === undefined) delete process.env.SITE_LOCK_STORE_DIR;
    else process.env.SITE_LOCK_STORE_DIR = previousStore;
    rmSync(store, { recursive: true, force: true });
  });
  Object.assign(state, {
    authConfig: { url: "http://127.0.0.1:54321", key: "test-key" },
    sessionClient: null,
    recoveryClient: null,
    admin: null,
    account: { roles: ["admin"] },
    ownerClientCalls: 0,
    cookies: new Map(),
  });
  process.env.LIVESCHOOL_SIGNUP_VERIFICATION_SECRET = "test-only-verification-secret";
  delete process.env.LIVESCHOOL_OWNER_EMAIL;
  delete process.env.LIVESCHOOL_OWNER_AUTH_UID;
});

test.after(() => {
  if (previousOwnerEmail === undefined) delete process.env.LIVESCHOOL_OWNER_EMAIL;
  else process.env.LIVESCHOOL_OWNER_EMAIL = previousOwnerEmail;
  if (previousOwnerId === undefined) delete process.env.LIVESCHOOL_OWNER_AUTH_UID;
  else process.env.LIVESCHOOL_OWNER_AUTH_UID = previousOwnerId;
  globalThis.fetch = previousFetch;
});

test("owner-created accounts reject passwords above the 72-byte Auth limit", async () => {
  const admin = ownerAdmin();
  const location = await redirected(addUser, {
    name: "Test Student",
    email: "student@example.test",
    password: "é".repeat(37),
    role: "student",
  });

  assert.equal(location, "/account?message=invalid");
  assert.deepEqual(admin.calls, []);
});

test("owner-created accounts preserve a password exactly at the 72-byte limit", async () => {
  const admin = ownerAdmin();
  const location = await redirected(addUser, {
    name: "Test Student",
    email: "student@example.test",
    password: "é".repeat(36),
    role: "student",
  });

  assert.equal(location, "/account?message=added");
  assert.equal(admin.calls[0][0], "createUser");
  assert.equal(admin.calls[0][1].password, "é".repeat(36));
});

test("password reset reports a failure to revoke existing sessions", async () => {
  const calls = [];
  state.recoveryClient = {
    auth: {
      async verifyOtp() { calls.push(["verifyOtp"]); return { error: null }; },
      async updateUser() { calls.push(["updateUser"]); return { error: null }; },
      async signOut(options) { calls.push(["signOut", options]); return { error: new Error("revocation failed") }; },
    },
  };

  const location = await redirected(resetPassword, {
    email: "student@example.test",
    code: "123456",
    password: "local-test-password",
    confirmPassword: "local-test-password",
  });

  assert.equal(location, "/login?message=revoke");
  assert.deepEqual(calls.at(-1), ["signOut", { scope: "global" }]);
});

test("password reset confirms success only after global sign-out succeeds", async () => {
  state.recoveryClient = {
    auth: {
      async verifyOtp() { return { error: null }; },
      async updateUser() { return { error: null }; },
      async signOut(options) {
        assert.deepEqual(options, { scope: "global" });
        return { error: null };
      },
    },
  };

  const location = await redirected(resetPassword, {
    email: "student@example.test",
    code: "123456",
    password: "local-test-password",
    confirmPassword: "local-test-password",
  });

  assert.equal(location, "/login?message=reset");
});

test("ordinary sign-out reports provider failure instead of claiming success", async () => {
  state.sessionClient = { auth: { async signOut() { return { error: new Error("sign-out failed") }; } } };

  const location = await redirected(signOut);

  assert.equal(location, "/account?message=signout-failed");
});

test("ordinary sign-out retains its successful account redirect", async () => {
  state.sessionClient = { auth: { async signOut() { return { error: null }; } } };

  assert.equal(await redirected(signOut), "/account");
});

test("OTP confirmation never provisions ownership even for a matching email", async () => {
  await writeSignupVerification("owner@example.com", Date.now());
  process.env.LIVESCHOOL_OWNER_EMAIL = " Owner@Example.com ";
  process.env.LIVESCHOOL_OWNER_AUTH_UID = "11111111-1111-4111-8111-111111111111";
  const admin = ownerAdmin();
  state.authConfig = { url: "http://127.0.0.1:54321", key: "test-key" };
  state.sessionClient = {
    auth: {
      async verifyOtp(input) {
        assert.deepEqual(input, { email: "owner@example.com", token: "123456", type: "email" });
        return {
          data: { user: {
            id: "11111111-1111-4111-8111-111111111111",
            email: "owner@example.com",
            email_confirmed_at: "2026-11-26T00:00:00Z",
          } },
          error: null,
        };
      },
    },
  };
  globalThis.fetch = async () => ({
    ok: true,
    async json() { return { mailer_autoconfirm: false }; },
  });

  const location = await redirected(verifySignupCode, { email: "unrelated@example.com", code: "123456" });

  assert.equal(location, "/account?from=login");
  assert.equal(state.cookies.size, 0);
  assert.deepEqual(admin.calls, []);
});

test("teacher signup preserves compact verification across resend and resolves the dashboard without granting a role", async () => {
  process.env.LIVESCHOOL_WEB_ORIGIN = "http://127.0.0.1:3100";
  await writeSignupVerification("teacher@example.test", Date.now() - 1, true);
  state.sessionClient = { auth: {
    async resend() { return { error: null }; },
    async verifyOtp({ token, email }) {
      assert.equal(token, "12345678");
      assert.equal(email, "teacher@example.test");
      return { error: null };
    },
  } };
  assert.equal(await redirected(resendSignupCode), "/register?message=resent");
  assert.equal((await readSignupVerification()).applicant, true);
  assert.equal(await redirected(verifySignupCode, { code: "12345678", next: "/admin" }), "/account?from=login");
  assert.equal(await readSignupVerification(), null);
  assert.equal(state.ownerClientCalls, 0);
});

test("OTP confirmation does not bootstrap an unconfigured or non-owner account", async () => {
  await writeSignupVerification("student@example.test", Date.now());
  const admin = ownerAdmin();
  state.sessionClient = {
    auth: {
      async verifyOtp() {
        return { data: { user: {
          id: "11111111-1111-4111-8111-111111111111",
          email: "student@example.test",
          email_confirmed_at: "2026-11-26T00:00:00Z",
        } }, error: null };
      },
    },
  };

  const location = await redirected(verifySignupCode, { email: "student@example.test", code: "123456" });

  assert.equal(location, "/account?from=login");
  assert.deepEqual(admin.calls, []);
  assert.equal(state.ownerClientCalls, 0);
});

test("OTP ignores posted email when the cookie is missing or altered", async () => {
  state.sessionClient = { auth: { verifyOtp() { assert.fail("Auth must not be called"); } } };
  const values = { email: "unrelated@example.com", code: "123456" };
  assert.equal(await redirected(verifySignupCode, values), "/register?message=code");
  await writeSignupVerification("student@example.test", Date.now());
  const [name] = state.cookies.keys();
  state.cookies.set(name, "tampered");
  assert.equal(await redirected(verifySignupCode, values), "/register?message=code");
});

test("unconfirmed or reused OTP preserves context for a safe retry", async () => {
  await writeSignupVerification("student@example.test", Date.now());
  state.sessionClient = { auth: { async verifyOtp() { return { error: { code: "otp_expired" } }; } } };
  assert.equal(await redirected(verifySignupCode, { code: "123456" }), "/register?message=code-invalid");
  assert.equal(state.cookies.size, 1);
});

test("returning unconfirmed users can request a code without a new signup or a fresh delay", async () => {
  process.env.LIVESCHOOL_WEB_ORIGIN = "http://127.0.0.1:3100";
  const credentials = { email: "returning@example.test", password: "fixture-password" };
  let calls = 0;
  state.sessionClient = { auth: {
    async signInWithPassword() { return { error: { code: "email_not_confirmed" } }; },
    async resend(input) {
      assert.equal(input.email, credentials.email);
      calls++;
      return { error: null };
    },
  } };
  assert.equal(await redirected(signIn, credentials), "/register?message=code");
  assert.equal(await redirected(resendSignupCode), "/register?message=resent");
  await redirected(signIn, credentials);
  assert.equal(await redirected(resendSignupCode), "/register?message=code-wait");
  assert.equal(calls, 1);
});

test("the fourth resend blocks only that email for an hour across cookies and allows OTP entry", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-17T12:00:00Z") });
  const email = "teacher@example.test";
  process.env.LIVESCHOOL_WEB_ORIGIN = "http://127.0.0.1:3100";
  let sends = 0;
  state.sessionClient = { auth: {
    async resend() { sends++; return { error: null }; },
    async verifyOtp() { return { error: null }; },
  } };
  const initial = await signupDelivery(email, "signup");
  assert.equal(initial.count, 0);
  await writeSignupVerification(email, initial.retryAt, true);
  for (let n = 1; n <= 4; n++) {
    t.mock.timers.tick(59999);
    assert.equal(await redirected(resendSignupCode), "/register?message=code-wait");
    t.mock.timers.tick(1);
    assert.equal(await redirected(resendSignupCode), "/register?message=resent");
    assert.equal(sends, n);
    assert.equal((await signupDelivery(email, "check")).count, n);
  }
  assert.equal((await readSignupVerification()).waitMs, 3600000);
  assert.equal((await readSignupVerification()).locked, true);
  assert.equal((await signupDelivery("another@example.test", "resend")).allowed, true);
  state.cookies.clear();
  await writeSignupVerification(email, Date.now(), true);
  t.mock.timers.tick(3599999);
  assert.equal((await signupDelivery(" Teacher@Example.Test ", "signup")).allowed, false);
  assert.equal(await redirected(resendSignupCode), "/register?message=code-wait");
  assert.equal(sends, 4);
  assert.equal(await redirected(verifySignupCode, { code: "12345678" }), "/account?from=login");
  t.mock.timers.tick(1);
  await writeSignupVerification(email, Date.now(), true);
  assert.equal(await redirected(resendSignupCode), "/register?message=resent");
  assert.equal(sends, 5);
  assert.equal((await signupDelivery(email, "check")).count, 1);
});

test("parallel resend attempts reserve exactly one slot, even when the provider fails", async () => {
  const email = "race@example.test";
  process.env.LIVESCHOOL_WEB_ORIGIN = "http://127.0.0.1:3100";
  let sends = 0;
  state.sessionClient = { auth: { async resend() { sends++; return { error: { status: 503 } }; } } };
  await writeSignupVerification(email, Date.now());
  const outcomes = await Promise.all(Array.from({ length: 8 }, () => redirected(resendSignupCode)));
  assert.equal(outcomes.filter(path => path.endsWith("code-failed")).length, 1);
  assert.equal(outcomes.filter(path => path.endsWith("code-wait")).length, 7);
  assert.equal(sends, 1);
  assert.equal((await signupDelivery(email, "check")).count, 1);
});

test("resend uses the trusted email and enforces a cooldown", async () => {
  process.env.LIVESCHOOL_WEB_ORIGIN = "http://127.0.0.1:3000";
  await writeSignupVerification("student@example.test", Date.now() - 1);
  let calls = 0;
  state.sessionClient = { auth: { async resend(input) {
    calls += 1;
    assert.equal(input.email, "student@example.test");
    return { error: null };
  } } };
  assert.equal(await redirected(resendSignupCode, { email: "unrelated@example.com" }), "/register?message=resent");
  assert.equal(await redirected(resendSignupCode), "/register?message=code-wait");
  assert.equal(calls, 1);
});

test("signup rejects bogus phone values before calling Auth", async () => {
  state.sessionClient = { auth: { signUp() { assert.fail("Auth must not be called"); } } };
  for (const phone of ["", "   ", "--------"]) {
    assert.equal(await redirected(signUp, { phone }), "/register?message=phone");
  }
});

test("signup persists the required contact phone and starts an encrypted OTP context", async () => {
  process.env.LIVESCHOOL_WEB_ORIGIN = "http://127.0.0.1:3000";
  const email = "learner@example.test";
  const phone = "01000000000";
  state.sessionClient = { auth: { async signUp(input) {
    assert.equal(input.email, email);
    assert.equal(input.options.data.contact_phone, phone);
    assert.equal("phone" in input, false);
    return { data: { session: null }, error: null };
  } } };
  assert.equal(await redirected(signUp, {
    name: "Test Learner", email, phone, kind: "student",
    password: "local-test-password", confirmPassword: "local-test-password",
  }), "/register?message=confirm");
  assert.equal(state.cookies.size, 1);
  assert.equal([...state.cookies.values()][0].includes(email), false);
});

test("existing confirmed users still sign in without providing a phone", async () => {
  state.sessionClient = { auth: { async signInWithPassword(input) {
    assert.deepEqual(input, { email: "learner@example.test", password: "local-test-password" });
    return { error: null };
  } } };
  assert.equal(await redirected(signIn, {
    email: "Learner@Example.Test", password: "local-test-password", next: "/student",
  }), "/student");
  assert.equal(state.cookies.size, 0);
});

test("non-owners/non-admins cannot write platform social settings (compatibility)", async () => {
  state.admin = { from() { assert.fail("settings must not be updated"); } };
  for (const role of ["student", "parent", "teacher", "manager", "support"]) {
    state.account = { roles: [role] };
    assert.equal(await redirected(saveSocialLinks, { facebook: "https://facebook.com/liveschool" }), "/account?message=denied");
  }
});

test("account management denies non-owners/non-admins before opening a privileged client (compatibility)", async () => {
  for (const roles of [[], ["student"], ["parent"], ["teacher"], ["manager"], ["support"]]) {
    state.account = { roles };
    assert.equal(await redirected(addUser, { role: "owner" }), "/account?message=denied");
    assert.equal(await redirected(removeUser, { confirmed: "on" }), "/account?message=denied");
  }
  state.account = null;
  assert.equal(await redirected(addUser), "/account?message=denied");
  assert.equal(state.ownerClientCalls, 0);
});

test("owner social settings save HTTPS platform URLs and omit cleared fields", async () => {
  let stored;
  const query = {
    eq(key, value) { assert.deepEqual([key, value], ["id", true]); return query; },
    select() { return query; },
    async maybeSingle() { return { data: { id: true }, error: null }; },
  };
  state.admin = { from(table) {
    assert.equal(table, "site_settings");
    return { update(value) { stored = value; return query; } };
  } };
  assert.equal(await redirected(saveSocialLinks, {
    facebook: "https://www.facebook.com/liveschool", whatsapp: "", instagram: "https://instagram.com/liveschool",
    tiktok: "https://www.tiktok.com/@liveschool", youtube: "https://www.youtube.com/@liveschool",
  }), "/admin/settings?social=saved#social-links");
  assert.deepEqual(stored, { social_links: {
    facebook: "https://www.facebook.com/liveschool", instagram: "https://instagram.com/liveschool",
    tiktok: "https://www.tiktok.com/@liveschool", youtube: "https://www.youtube.com/@liveschool",
  } });
  for (const facebook of ["javascript:alert(1)", "https://facebook.com.example.com/liveschool"]) {
    assert.equal(await redirected(saveSocialLinks, { facebook }), "/admin/settings?social=invalid#social-links");
  }
});
