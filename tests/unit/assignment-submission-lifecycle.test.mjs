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

const { submitPortalAssignment, reviewPortalAssignment } = await import("../../src/features/assignments/live-assignment-actions.ts");
const id = "11111111-1111-4111-8111-111111111111";

test("teacher feedback checks the exact learner before mutation", async () => {
  const learner = "22222222-2222-4222-8222-222222222222";
  const form = new FormData();
  form.set("feedback","Reviewed");
  globalThis.assignmentActor = { roles:["teacher"],user:{id:"t"} };
  let writes = 0;
  globalThis.assignmentClient = { rpc(fn, args) {
    assert.equal(fn,"teacher_assignment_write");
    assert.deepEqual(args,{p_action:"review",p_id:id,p_student:learner,p_feedback:"Reviewed"});
    writes++;
    return { data:id,error:null };
  }, from(table) {
    return {
      select() { return this; }, eq() { return this; },
      update() { assert.fail("no privileged feedback writes"); },
      maybeSingle() { return { data:table==="course_assignments" ? {course_id:"c"} : {assignment_id:id,student_id:learner},error:null }; },
    };
  } };
  globalThis.assignmentScope = { ids:["c"], canReview:(course,student)=>course==="c" && student===learner };
  await assert.rejects(reviewPortalAssignment(id,id,form), /message=failed/);
  assert.equal(writes,0);
  await assert.rejects(reviewPortalAssignment(id,learner,form), /message=saved/);
  assert.equal(writes,1);
});

async function submit(roles, courseIds, archivedAt, dueOn = null) {
  const inserted = [];
  globalThis.assignmentActor = { roles, user: { id: "student" } };
  globalThis.assignmentScope = { ids: courseIds, error: false };
  globalThis.assignmentClient = {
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
