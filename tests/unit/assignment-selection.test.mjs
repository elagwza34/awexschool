import assert from "node:assert/strict";
import test from "node:test";
import { assignmentNoticeHref, assignmentSelection } from "../../src/features/assignments/assignment-selection.ts";
const id="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
test("assignment notifications select the originating assignment in the relevant workspace", () => {
  assert.equal(assignmentNoticeHref("teacher",id), "/teacher/assignments?task="+id);
  assert.equal(assignmentNoticeHref("teacher","//invalid"), "/teacher/assignments");
  assert.equal(assignmentNoticeHref("parent",id), "/parent/assignments?assignment="+id);
  assert.equal(assignmentNoticeHref("student","//invalid"), "/student/assignments");
});
test("absent, valid and rejected assignment selections remain distinct", () => {
  assert.equal(assignmentSelection(undefined),undefined);
  assert.equal(assignmentSelection(id.toUpperCase()), id);
  assert.equal(assignmentSelection([id,id]),null);
  assert.equal(assignmentSelection(""),null);
});
