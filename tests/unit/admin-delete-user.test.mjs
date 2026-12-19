import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const serverModule = `data:text/javascript,
export function getAccount(){ return Promise.resolve(globalThis.__deleteState.account); }
export function ownerClient(){ return globalThis.__deleteState.admin; }
export function sessionClient(){ return Promise.resolve(null); }
export function authConfig(){ return null; }
`;
const navigationModule = `data:text/javascript,
export function redirect(url){ const e = new Error("NEXT_REDIRECT"); e.digest = "NEXT_REDIRECT;replace;" + url + ";307;"; throw e; }
`;
const cacheModule = `data:text/javascript,
export function revalidatePath(){}
`;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/supabase/server")
      return { url: serverModule, shortCircuit: true };
    if (specifier === "next/navigation")
      return { url: navigationModule, shortCircuit: true };
    if (specifier === "next/cache")
      return { url: cacheModule, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});

const { deleteUser, setAccountStatus, createUser } = await import(
  "../../src/features/auth/admin-user-actions.ts"
);

const SELF = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

function makeAdmin({
  roles = [],
  email = "user@example.test",
  adminCount = 5,
  deleteError = null,
  blockers = [],
  linkedTable,
  deleted = [],
  updateError = null,
  authError = null,
  finish = "complete",
  calls = [],
  createError = null,
  assignOk = true,
  assignError = null,
} = {}) {
  return {
    from(table) {
      if (table === "account_roles")
        return {
          select(_cols, opts) {
            if (opts && opts.count)
              return { eq: () => Promise.resolve({ count: adminCount, error: null }) };
            return {
              eq: () =>
                Promise.resolve({ data: roles.map((role_code) => ({ role_code })), error: null }),
            };
          },
        };
      if (["courses", "learning_groups", "class_sessions"].includes(table))
        return { select: () => ({ eq: () => ({ limit: async () => ({
          data: table === linkedTable ? [{ id: "linked" }] : [], error: null,
        }) }) }) };
      if (table === "profiles")
        return {
          select: () => ({ eq: () => ({ maybeSingle: () => ({
            overrideTypes: async () => ({ data: { display_name: "Alias", teacher_profiles: { full_name: "Teacher Name" } }, error: null }),
          }) }) }),
          update: () => ({
            eq: () => ({
              select: () => ({
                maybeSingle: () => Promise.resolve({ data: { user_id: OTHER }, error: updateError }),
              }),
            }),
          }),
        };
      if (table === "account_lifecycle_audit")
        return { insert: () => Promise.resolve({ error: null }) };
      return { select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) };
    },
    rpc: (fn, args) => {
      if (fn === "transition_account") {
        calls.push(args.p_step);
        return Promise.resolve({ data: args.p_step === "begin" ? "pending" : finish, error: updateError });
      }
      if (fn === "delete_blockers") return Promise.resolve({ data: blockers, error: null });
      if (fn === "assign_created_account_role")
        return Promise.resolve({ data: assignOk, error: assignError });
      return Promise.resolve({ data: null, error: null });
    },
    auth: {
      admin: {
        getUserById: () => Promise.resolve({ data: { user: { email } }, error: null }),
        deleteUser: async (id) => { deleted.push(id); return { error: deleteError }; },
        updateUserById: (id) => {
          calls.push("auth");
          if (authError === "timeout") throw Error("timeout");
          return Promise.resolve({ data: { user: { id } }, error: authError });
        },
        createUser: () => Promise.resolve({ data: { user: { id: OTHER } }, error: createError }),
      },
    },
  };
}

function form(userId, { tab = "student", confirmed = "on", confirmName = "on", action } = {}) {
  const data = new FormData();
  data.set("userId", userId);
  data.set("tab", tab);
  if (confirmed) data.set("confirmed", confirmed);
  if (confirmName) data.set("confirmName", confirmName);
  if (action) data.set("action", action);
  return data;
}

async function run(state, data, fn = deleteUser) {
  globalThis.__deleteState = {
    account: { user: { id: SELF }, name: "Admin", roles: ["admin"] },
    admin: makeAdmin(),
    ...state,
  };
  try {
    await fn(data);
    return null;
  } catch (error) {
    return error.digest ?? error.message;
  }
}

test("admin can delete an unlinked teacher after confirming the full name", async () => {
  const deleted = [];
  const data = form(OTHER, { tab: "teacher" });
  data.set("typedName", " Teacher Name ");
  assert.match(await run({ admin: makeAdmin({ roles: ["teacher"], deleted }) }, data), /\/admin\/teachers\?message=deleted/);
  assert.deepEqual(deleted, [OTHER]);
});

test("teacher deletion checks role, confirmation and linked records on the server", async () => {
  for (const scenario of [
    { roles: ["student"] }, { roles: ["teacher", "admin"] }, { tab: "student" },
    { name: "Alias" }, { name: "" }, { blockers: ["public.payments"] },
    ...["courses", "learning_groups", "class_sessions"].map((linkedTable) => ({ linkedTable })),
  ]) {
    const deleted = [];
    const data = form(OTHER, { tab: scenario.tab ?? "teacher" });
    data.set("typedName", scenario.name ?? "Teacher Name");
    const admin = makeAdmin({ roles: ["teacher"], deleted, ...scenario });
    assert.match(await run({ admin }, data), /message=(invalid|delete-failed|blocked)/);
    assert.deepEqual(deleted, []);
  }
});

test("deleteUser blocks self-deletion", async () => {
  assert.match(await run({}, form(SELF)), /message=self/);
});

test("deleteUser requires the second confirmation", async () => {
  assert.match(await run({}, form(OTHER, { confirmName: null })), /message=invalid/);
});

test("deleteUser blocks restricted dependents", async () => {
  const digest = await run(
    { admin: makeAdmin({ roles: ["student"], blockers: ["public.session_attendance"] }) },
    form(OTHER),
  );
  assert.match(digest, /message=blocked/);
});

test("deleteUser blocks the retired owner email", async () => {
  process.env.LIVESCHOOL_OWNER_EMAIL = "owner@example.test";
  const digest = await run(
    { admin: makeAdmin({ roles: ["student"], email: "owner@example.test" }) },
    form(OTHER),
  );
  assert.match(digest, /message=delete-failed/);
});

test("deleteUser deletes an ordinary user", async () => {
  const digest = await run(
    { admin: makeAdmin({ roles: ["student"] }) },
    form(OTHER, { tab: "student" }),
  );
  assert.match(digest, /\/admin\/people\?tab=student&message=deleted/);
});

test("deleteUser surfaces a delete failure", async () => {
  const digest = await run(
    { admin: makeAdmin({ roles: ["student"], deleteError: { message: "boom" } }) },
    form(OTHER),
  );
  assert.match(digest, /message=delete-failed/);
});

for (const authError of ["timeout", { code: "ban-failed" }]) {
  test("Auth failure never completes suspension: " + JSON.stringify(authError), async () => {
    const calls = [];
    const result = await run({ admin: makeAdmin({ calls, authError }) },
      form(OTHER, { action: "deactivate" }), setAccountStatus);
    assert.match(result, /message=status-incomplete/);
    assert.deepEqual(calls, ["begin", "auth", "failed"]);
  });
}
for (const action of ["deactivate", "reactivate"]) {
  test(action + " fails closed on live sessions", async () => {
    const calls = [];
    const result = await run({ admin: makeAdmin({ calls, finish: "sessions-pending" }) },
      form(OTHER, { action }), setAccountStatus);
    assert.match(result, /message=status-incomplete/);
    assert.deepEqual(calls, ["begin", "auth", "verify"]);
  });
}
test("setAccountStatus deactivates a user", async () => {
  const digest = await run(
    { admin: makeAdmin({ roles: ["student"] }) },
    form(OTHER, { action: "deactivate" }),
    setAccountStatus,
  );
  assert.match(digest, /message=deactivated/);
});

test("setAccountStatus reactivates a user", async () => {
  const digest = await run(
    { admin: makeAdmin({ roles: ["student"] }) },
    form(OTHER, { action: "reactivate" }),
    setAccountStatus,
  );
  assert.match(digest, /message=reactivated/);
});

test("setAccountStatus blocks self-deactivation", async () => {
  const digest = await run({}, form(SELF, { action: "deactivate" }), setAccountStatus);
  assert.match(digest, /message=self/);
});

test("setAccountStatus maps the last-admin trigger", async () => {
  const digest = await run(
    { admin: makeAdmin({ roles: ["admin"], updateError: { code: "23514" } }) },
    form(OTHER, { action: "deactivate" }),
    setAccountStatus,
  );
  assert.match(digest, /message=last-admin/);
});

test("setAccountStatus rejects an invalid action", async () => {
  const digest = await run({}, form(OTHER, { action: "explode" }), setAccountStatus);
  assert.match(digest, /message=invalid/);
});

test("both actions deny non-admins", async () => {
  for (const fn of [deleteUser, setAccountStatus]) {
    globalThis.__deleteState = {
      account: { user: { id: SELF }, name: "Learner", roles: ["student"] },
      admin: makeAdmin(),
    };
    let digest = null;
    try {
      await fn(form(OTHER, { action: "deactivate" }));
    } catch (error) {
      digest = error.digest ?? error.message;
    }
    assert.match(digest, /message=denied/);
  }
});

function createForm({ role = "student", name = "Test User", email = "new@example.test", password = "password1234" } = {}) {
  const data = new FormData();
  data.set("role", role);
  data.set("name", name);
  data.set("email", email);
  data.set("password", password);
  return data;
}

test("createUser denies non-admins", async () => {
  globalThis.__deleteState = {
    account: { user: { id: SELF }, name: "Learner", roles: ["student"] },
    admin: makeAdmin(),
  };
  let digest = null;
  try {
    await createUser(createForm());
  } catch (error) {
    digest = error.digest ?? error.message;
  }
  assert.match(digest, /message=denied/);
});

test("createUser rejects invalid input", async () => {
  const digest = await run({}, createForm({ email: "not-an-email" }), createUser);
  assert.match(digest, /message=invalid/);
});

test("createUser creates an account", async () => {
  const digest = await run({}, createForm({ role: "teacher" }), createUser);
  assert.match(digest, /\/admin\/people\?tab=teacher&message=created/);
});

test("createUser cleans up when role assignment fails", async () => {
  const digest = await run(
    { admin: makeAdmin({ assignOk: false }) },
    createForm(),
    createUser,
  );
  assert.match(digest, /message=create-failed/);
});

test("createUser surfaces a create failure", async () => {
  const digest = await run(
    { admin: makeAdmin({ createError: { message: "boom" } }) },
    createForm(),
    createUser,
  );
  assert.match(digest, /message=create-failed/);
});
