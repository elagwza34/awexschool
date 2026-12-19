import assert from "node:assert/strict";
import test from "node:test";
import { teacherNavigation, teacherPagePermissions } from "../../src/features/auth/teacher-sections.ts";
test("stored teacher permission keys survive independently of the retired URLs", () => {
  assert.deepEqual([...teacherPagePermissions].sort(), [
    "page:account", "page:assignments", "page:attendance", "page:chat",
    "page:courses", "page:finance", "page:groups", "page:help", "page:overview",
    "page:progress", "page:remedial", "page:sessions",
  ]);
});

test("V2 navigation preserves exact section order and account", () => {
  assert.deepEqual(teacherNavigation.map(({href}) => href), ["/teacher","/teacher/courses","/teacher/groups","/teacher/remedial-classes","/teacher/sessions","/teacher/attendance","/teacher/assignments","/teacher/progress","/teacher/finance","/teacher/inbox","/teacher/help","/account?portal=teacher"]);
});
