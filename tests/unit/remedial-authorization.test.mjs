import assert from "node:assert/strict";
import test from "node:test";

function canViewClass({ selected, managing, owner, allowedView, teacherCanViewClass, studentCanViewClass, parentCanViewClass, authError }) {
  return Boolean(selected && !authError && (
    (managing && (owner || allowedView))
    || teacherCanViewClass
    || studentCanViewClass
    || parentCanViewClass
  ));
}

function canScheduleClass({ selected, managing, allowedSchedule, authError }) {
  return Boolean(selected && !authError && managing && allowedSchedule);
}

function canOpenConversation({ selected, teacherCanViewClass, studentCanViewClass, authError }) {
  return Boolean(selected && selected.status === "active" && !authError && (
    teacherCanViewClass || studentCanViewClass
  ));
}

const activeClass = { id: "c1", status: "active", teacher_id: "t1" };
const scheduledClass = { id: "c2", status: "scheduled", teacher_id: "t1" };
const draftClass = { id: "c3", status: "draft", teacher_id: "t1" };

test("assigned teacher can view assigned class", () => {
  assert.equal(canViewClass({
    selected: activeClass, managing: false, owner: false, allowedView: false,
    teacherCanViewClass: true, studentCanViewClass: false, parentCanViewClass: false, authError: false,
  }), true);
});

test("unassigned teacher cannot view class", () => {
  assert.equal(canViewClass({
    selected: activeClass, managing: false, owner: false, allowedView: false,
    teacherCanViewClass: false, studentCanViewClass: false, parentCanViewClass: false, authError: false,
  }), false);
});

test("enrolled student can view active class", () => {
  assert.equal(canViewClass({
    selected: activeClass, managing: false, owner: false, allowedView: false,
    teacherCanViewClass: false, studentCanViewClass: true, parentCanViewClass: false, authError: false,
  }), true);
});

test("unenrolled student cannot view class", () => {
  assert.equal(canViewClass({
    selected: activeClass, managing: false, owner: false, allowedView: false,
    teacherCanViewClass: false, studentCanViewClass: false, parentCanViewClass: false, authError: false,
  }), false);
});

test("parent with linked enrolled child can view class", () => {
  assert.equal(canViewClass({
    selected: activeClass, managing: false, owner: false, allowedView: false,
    teacherCanViewClass: false, studentCanViewClass: false, parentCanViewClass: true, authError: false,
  }), true);
});

test("parent with unlinked child cannot view class", () => {
  assert.equal(canViewClass({
    selected: activeClass, managing: false, owner: false, allowedView: false,
    teacherCanViewClass: false, studentCanViewClass: false, parentCanViewClass: false, authError: false,
  }), false);
});

test("authorization query error denies access for all non-managing roles", () => {
  assert.equal(canViewClass({
    selected: activeClass, managing: false, owner: false, allowedView: false,
    teacherCanViewClass: true, studentCanViewClass: true, parentCanViewClass: true, authError: true,
  }), false);
});

test("managing staff with view capability can view class", () => {
  assert.equal(canViewClass({
    selected: activeClass, managing: true, owner: false, allowedView: true,
    teacherCanViewClass: false, studentCanViewClass: false, parentCanViewClass: false, authError: false,
  }), true);
});

test("owner can view class without explicit view grant", () => {
  assert.equal(canViewClass({
    selected: activeClass, managing: true, owner: true, allowedView: false,
    teacherCanViewClass: false, studentCanViewClass: false, parentCanViewClass: false, authError: false,
  }), true);
});

test("assigned teacher cannot schedule on scheduled class (teachers not authorized)", () => {
  assert.equal(canScheduleClass({
    selected: scheduledClass, managing: false, allowedSchedule: false, authError: false,
  }), false);
});

test("assigned teacher cannot schedule on active class (teachers not authorized)", () => {
  assert.equal(canScheduleClass({
    selected: activeClass, managing: false, allowedSchedule: false, authError: false,
  }), false);
});

test("assigned teacher cannot schedule on draft class", () => {
  assert.equal(canScheduleClass({
    selected: draftClass, managing: false, allowedSchedule: false, authError: false,
  }), false);
});

test("unassigned teacher cannot schedule on active class", () => {
  assert.equal(canScheduleClass({
    selected: activeClass, managing: false, allowedSchedule: false, authError: false,
  }), false);
});

test("managing staff with schedule capability can schedule", () => {
  assert.equal(canScheduleClass({
    selected: activeClass, managing: true, allowedSchedule: true, authError: false,
  }), true);
});

test("managing staff without schedule capability cannot schedule", () => {
  assert.equal(canScheduleClass({
    selected: activeClass, managing: true, allowedSchedule: false, authError: false,
  }), false);
});

test("authorization error blocks scheduling", () => {
  assert.equal(canScheduleClass({
    selected: activeClass, managing: true, allowedSchedule: true, authError: true,
  }), false);
});

test("assigned teacher can open conversation on active class", () => {
  assert.equal(canOpenConversation({
    selected: activeClass, teacherCanViewClass: true, studentCanViewClass: false, authError: false,
  }), true);
});

test("enrolled student can open conversation on active class", () => {
  assert.equal(canOpenConversation({
    selected: activeClass, teacherCanViewClass: false, studentCanViewClass: true, authError: false,
  }), true);
});

test("parent cannot open conversation even on active class", () => {
  assert.equal(canOpenConversation({
    selected: activeClass, teacherCanViewClass: false, studentCanViewClass: false, authError: false,
  }), false);
});

test("conversation not available on non-active class", () => {
  assert.equal(canOpenConversation({
    selected: scheduledClass, teacherCanViewClass: true, studentCanViewClass: true, authError: false,
  }), false);
});

test("authorization error blocks conversation access", () => {
  assert.equal(canOpenConversation({
    selected: activeClass, teacherCanViewClass: true, studentCanViewClass: true, authError: true,
  }), false);
});