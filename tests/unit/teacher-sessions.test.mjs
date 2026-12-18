import test from "node:test";
import assert from "node:assert/strict";
import { teacherDate, teacherSessionPage, teacherSessions, lessonForTeacher } from "../../src/features/sessions/teacher-sessions.ts";

const now = new Date("2026-12-17T09:00:00Z");
const teacher = { id: "t", name: "Teacher" };
const session = { id: "session", teacher_id: "t", title: "Session", status: "scheduled",
  starts_at: "2026-12-17T08:30:00Z", ends_at: "2026-12-17T09:30:00Z",
  remedial_class_id: null, learning_groups: { name: "Group" }, remedial_classes: null };

test("rejects other teachers and never exposes a raw meeting URL", () => {
  assert.equal(lessonForTeacher({ ...session, teacher_id: "other" }, teacher, now), null);
  const lesson = lessonForTeacher({ ...session, meeting_url: "secret" }, teacher, now);
  assert.equal(lesson.joinPath, "/teacher/session-meeting?session=session");
  assert.equal(lesson.time, "10:30");
  assert.equal(lesson.duration, 60);
  assert.equal(JSON.stringify(lesson).includes("secret"), false);
  for (const status of ["completed", "cancelled"]) {
    const closed = lessonForTeacher({ ...session, status }, teacher, now);
    assert.equal(closed.status, status);
    assert.equal(closed.joinPath, undefined);
  }
  assert.equal(lessonForTeacher(session, teacher, new Date(session.ends_at)).joinPath, undefined);
});

test("teacher schedule keeps remedial lessons and validates query parameters", () => {
  const remedial = lessonForTeacher({ ...session, remedial_class_id: "class", remedial_classes: [{ name: "Review" }] }, teacher, now);
  assert.match(remedial.groupName, /Review/);
  for (const invalid of ["2026-02-29", "invalid", ["2026-01-01"], "9999-12-31"]) {
    assert.equal(teacherDate(invalid, "today"), "today");
  }
  assert.equal(teacherDate("2028-02-29", "today"), "2028-02-29");
  for (const invalid of [0, "-1", "1e5", "9999999", ["2"]]) assert.equal(teacherSessionPage(invalid), 1);
  assert.equal(teacherSessionPage("2"), 2);
});

function fixture(data, error = null) {
  const calls = [];
  const db = { calls, overrideTypes: () => ({ data, error }) };
  for (const method of ["from", "select", "eq", "order", "gte", "lt", "gt", "range"]) {
    db[method] = (...args) => { calls.push([method, ...args]); return db; };
  }
  return db;
}

test("teacher list retains ongoing meetings, scopes the query and paginates deterministically", async () => {
  const db = fixture(Array.from({ length: 26 }, (_, i) => ({ ...session, id: String(i) })));
  const result = await teacherSessions(db, teacher, { page: 2 }, now);
  assert.equal(result.more, true);
  assert.equal(result.lessons.length, 25);
  assert.deepEqual(db.calls.slice(2), [
    ["eq","teacher_id","t"], ["order","starts_at"], ["order","id"], ["eq","status","scheduled"],
    ["gt","ends_at",now.toISOString()], ["range",25,50],
  ]);
  assert.equal(await teacherSessions(fixture([], {}), teacher, { page: 1 }, now), null);
  assert.deepEqual(await teacherSessions(fixture([]), teacher, { page: 1 }, now), { lessons: [], more: false });
});

test("calendar fetches the requested Cairo week including daylight saving changes", async () => {
  const db = fixture([session, { ...session, teacher_id: "other" }]);
  const result = await teacherSessions(db, teacher, { start: "2026-04-18", end: "2026-04-25" }, now);
  assert.deepEqual(db.calls.slice(-2), [
    ["gte","starts_at","2026-04-17T22:00:00.000Z"], ["lt","starts_at","2026-04-24T21:00:00.000Z"],
  ]);
  assert.equal(result.lessons.length, 1);
});

test("daily filter uses Cairo's first valid minute across the April jump",async()=>{
  const db=fixture([]);
  await teacherSessions(db,teacher,{page:1,day:"2026-04-24",filter:"today"},now);
  assert.deepEqual(db.calls.filter(([op])=>op==="gte" || op==="lt"),[
    ["gte","starts_at","2026-04-23T22:00:00.000Z"],["lt","starts_at","2026-04-24T21:00:00.000Z"],
  ]);
});
