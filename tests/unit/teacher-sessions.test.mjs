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

test("parent tools retain parent scope and the student shell keeps its own boundary", () => {
  const layout = read("app/(portals)/student/layout.tsx");
  assert.match(layout, /PortalBoundary role="student"/);
  assert.doesNotMatch(layout, /role="teacher"/);
  for (const section of ["attendance","assignments"]) {
    const source = read("app/(portals)/parent/"+section+"/page.tsx");
    assert.ok(source.includes('role="parent"'));
    assert.doesNotMatch(source,/role="teacher"/);
    const path = section === "assignments" ? "assessments" : section;
    assert.doesNotMatch(read("app/(portals)/student/"+path+"/page.tsx"), /role="parent"|role="teacher"/);
  }
});

test("a teacher account does not receive administrative attendance capabilities", () => {
  const source = read("features/attendance/lib/admin-attendance-data.ts");
  assert.doesNotMatch(source,/hasRole\(roles, "teacher"\)/);
  assert.match(source,/caps.add\("attendance.record"\)/);
});
