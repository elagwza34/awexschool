import test from "node:test";
import assert from "node:assert/strict";
import { canManageExams, examDestination, examId } from "../../src/features/exams/access.ts";

test("exam links follow live roles and preserve dual-role learner access", () => {
  for (const role of ["student", "parent"]) {
    assert.equal(examDestination([role]), "/exams");
    assert.equal(canManageExams([role]), false);
  }
  for (const role of ["admin", "manager"]) {
    assert.equal(examDestination([role]), "/exam-management");
    assert.equal(examDestination([role, "parent"]), "/exams");
    assert.equal(canManageExams([role, "parent"]), true);
  }
  assert.equal(examDestination(["teacher", "parent"]), "/exams");
  assert.equal(canManageExams(["teacher"]), false);
  for (const roles of [[], ["teacher"], ["customer_service"], ["support"], ["owner"]]) {
    assert.equal(examDestination(roles), null);
  }
});

test("exam IDs require UUID grouping", () => {
  assert.ok(examId.test("10000000-0000-4000-8000-000000000001"));
  for (const value of ["-".repeat(36), "a".repeat(36), "", "../account"]) assert.equal(examId.test(value), false);
});
