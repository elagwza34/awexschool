import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/navigation") {
      return { url: "data:text/javascript,export function redirect(path) { throw new Error(path); }", shortCircuit: true };
    }
    if (specifier === "@/lib/supabase/server") {
      return { url: "data:text/javascript,export const getAccount = () => globalThis.assignmentActor, ownerClient = () => globalThis.assignmentClient, sessionClient = ownerClient;", shortCircuit: true };
    }
    if (specifier === "./live-assignment-access") {
      return { url: "data:text/javascript,export const assignmentScope = () => globalThis.assignmentScope, cairoDate = () => '2026-12-11';", shortCircuit: true };
    }
    if (specifier === "@/shared/utils/mutation-result") {
      return { url: new URL("../../src/shared/utils/mutation-result.ts", import.meta.url).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const actions = await import("../../src/features/assignments/live-assignment-actions.ts");
const id = "11111111-1111-4111-8111-111111111111";

const { submitPortalAssignment } = actions;
test("retired teacher writes cannot fall through to privileged assignment actions", async () => {
  globalThis.assignmentActor = { roles: ["teacher"], user: { id: "t" } };
  globalThis.assignmentClient = {
    from() { assert.fail("teacher reached an administrative table"); },
    rpc() { assert.fail("teacher reached a retired RPC"); },
  };
  assert.equal("reviewPortalAssignment" in actions, false);
  for (const operation of [
    () => actions.publishPortalAssignment(new FormData()),
    () => actions.updatePortalAssignment(id, new FormData()),
    () => actions.deletePortalAssignment(id),
    () => actions.archivePortalAssignment(id, true),
  ]) await assert.rejects(operation, /\/account/);
});

async function submit(roles, courseIds, archivedAt, dueOn = null) {
  const inserted = [];
  globalThis.assignmentActor = { roles, user: { id: "student" } };
  globalThis.assignmentScope = { ids: courseIds, error: false };
  globalThis.assignmentClient = {
    rpc(name) { assert.equal(name, "homework_exception_list"); return { data: [], error: null }; },
    from(table) {
      const query = {
        select() { return query; },
        eq() { return query; },
        maybeSingle() { return { data: { course_id: "course", due_on: dueOn, archived_at: archivedAt }, error: null }; },
        insert(value) { inserted.push({ table, ...value }); return query; },
        single() { return { data: { assignment_id: id }, error: null }; },
      };
      return query;
    },
  };
  const form = new FormData();
  form.set("response", "Learner submission");
  const outcome = await submitPortalAssignment(id, form).then(
    () => "no redirect",
    (error) => error.message,
  );
  return { inserted, outcome };
}

test("eligible student can submit an active assignment on the due date", async () => {
  const { inserted, outcome } = await submit(["student"], ["course"], null, "2026-12-11");
  assert.match(outcome, /message=saved$/);
  assert.deepEqual(inserted, [{ table: "course_assignment_submissions", assignment_id: id, student_id: "student", response: "Learner submission" }]);
});

test("submission rejects archived, overdue and out-of-scope assignments", async () => {
  for (const result of [
    await submit(["student"], ["course"], "2026-12-10T10:00:00Z"),
    await submit(["student"], ["course"], null, "2026-12-10"),
    await submit(["student"], [], null),
  ]) {
    assert.match(result.outcome, /message=failed$/);
    assert.deepEqual(result.inserted, []);
  }
  assert.deepEqual(await submit(["parent"], ["course"], null), { outcome: "/account", inserted: [] });
});
