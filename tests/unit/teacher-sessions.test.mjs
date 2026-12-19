import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../../src/" + path, import.meta.url), "utf8");

test("teacher account management retains onboarding without academic assignment or profile review", () => {
  const source = read("dashboards/admin/pages/teacher-accounts.tsx");
  assert.match(source,/TeacherOnboardingDialog/);
  assert.match(source,/AdminTeachersRoster/);
  assert.doesNotMatch(source,/assignCourseTeacher|ProfileReviewQueue|learning_groups/);
});

test("the independent catalog retains enrollment review without assigning drafts", () => {
  const source = read("features/catalog/catalog-admin-actions.ts");
  assert.match(source,/reviewEnrollment/);
  assert.doesNotMatch(source,/assign_course_draft|assignDraft/);
});

test("no teacher role is offered by the learner attendance and assignment routes", () => {
  for (const role of ["parent","student"]) {
    for (const section of ["attendance","assignments"]) {
      const source = read("app/(portals)/"+role+"/"+section+"/page.tsx");
      assert.ok(source.includes('role="'+role+'"'));
      assert.doesNotMatch(source,/role="teacher"/);
    }
  }
});

test("a teacher account does not receive administrative attendance capabilities", () => {
  const source = read("features/attendance/lib/admin-attendance-data.ts");
  assert.doesNotMatch(source,/hasRole\(roles, "teacher"\)/);
  assert.match(source,/caps.add\("attendance.record"\)/);
});
