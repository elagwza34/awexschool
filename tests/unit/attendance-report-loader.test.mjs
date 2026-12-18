import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/supabase/server") {
      return { url: "data:text/javascript,export const ownerClient = () => globalThis.attendanceFixture;", shortCircuit: true };
    }
    if (["./attendance-period", "./embedded-relation", "./reports-data", "./attendance-metrics"].includes(specifier)) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { loadReports } = await import("../../src/features/attendance/lib/reports-data.ts");
const { loadStudentList, loadTeacherList } = await import("../../src/features/attendance/lib/student-teacher-data.ts");
const dates = { from: "2026-12-06", to: "2026-12-12" };

function fixture(failedTable, extraRecords = 0, prepare = () => {}) {
  const sessions = [
    { id: "regular", status: "completed", starts_at: "2026-12-05T22:30:00Z", teacher_id: "teacher" },
    { id: "remedial", status: "completed", starts_at: "2026-12-08T09:00:00Z", teacher_id: "teacher", remedial_class_id: "class" },
    { id: "cancelled", status: "cancelled", starts_at: "2026-12-08T09:00:00Z", teacher_id: "teacher" },
  ];
  const records = [
    { session_id: "regular", student_id: "first", status: "present" },
    { session_id: "regular", student_id: "second", status: "late" },
    { session_id: "remedial", student_id: "second", status: "absent" },
    { session_id: "remedial", student_id: "unrelated", status: "present" },
  ];
  for (let id = 0; id < extraRecords; id += 1) {
    records.push({ session_id: "regular", student_id: `extra-${id}`, status: "present" });
  }
  const tables = {
    profiles: ["teacher", "other"].map(user_id => ({ user_id, status: "active", "account_roles.role_code": "teacher" })),
    group_members: ["a", "b"].map(group_id => ({
      group_id, student_id: "first", "learning_groups.active": true, "profiles.status": "active",
      learning_groups: { name: group_id },
    })),
    class_sessions: sessions.map(row => ({ ...row, group_id: row.id === "regular" ? "a" : null })),
    session_attendance: records.map(record => ({ ...record, marked_at: "2026-12-09T06:00:00Z" })),
    session_roster_entries: records.filter(({ student_id }) => student_id !== "unrelated"),
  };
  if (failedTable?.startsWith("student:")) {
    failedTable = failedTable.slice(8);
    tables.class_sessions.push({ ...sessions[0], id: "other", group_id: "b" });
    tables.session_roster_entries.push({ session_id: "other", student_id: "first" });
  }
  prepare(tables);
  return {
    from(table) {
      let rows = tables[table];
      const query = {
        select() { return query; },
        order() { return query; },
        gte(key, value) { rows = rows.filter((row) => row[key] >= value); return query; },
        lt(key, value) { rows = rows.filter((row) => row[key] < value); return query; },
        eq(key, value) { rows = rows.filter((row) => row[key] === value); return query; },
        in(key, values) { rows = rows.filter((row) => values.includes(row[key])); return query; },
        range(start, end) { rows = rows.slice(start, end + 1); if (start && failedTable === table + ":later") rows = null; return query; },
        then(resolve, reject) {
          return Promise.resolve({ data: rows, error: table === failedTable }).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

test("teacher list batches completed sessions and counts each marked session once", async () => {
  const db = fixture();
  const reads = [];
  globalThis.attendanceFixture = { from(table) { reads.push(table); return db.from(table); } };
  const result = await loadTeacherList({ customRange: dates, page: 1, pageSize: 10 });
  assert.deepEqual(reads, ["profiles", "class_sessions", "session_attendance"]);
  assert.deepEqual(result.teachers.map(t => [t.sessionsHeld, t.submittedRecords]), [[2, 2], [0, 0]]);
  for (const table of ["class_sessions", "session_attendance"]) {
    globalThis.attendanceFixture = fixture(table);
    assert.equal((await loadTeacherList({ customRange: dates, page: 1, pageSize: 10 })).error, true);
  }
});

test("student summaries isolate groups and preserve unmarked eligibility", async () => {
  globalThis.attendanceFixture = fixture("student:");
  const result = await loadStudentList({ customRange: dates, page: 1, pageSize: 10 });
  assert.equal(result.error, false);
  assert.deepEqual(result.students.map(s => [s.groupName, s.totalEligible, s.presentCount, s.unmarkedCount, s.absentCount]),
    [["a", 1, 1, 0, 0], ["b", 1, 0, 1, 0]]);
  for (const table of ["class_sessions", "session_roster_entries", "session_attendance"]) {
    globalThis.attendanceFixture = fixture("student:" + table);
    assert.equal((await loadStudentList({ customRange: dates, page: 1, pageSize: 10 })).error, true);
  }
});

test("report derives weekly totals and class comparison from held-session rosters", async () => {
  globalThis.attendanceFixture = fixture();
  const result = await loadReports("custom", dates);
  assert.equal(result.error, false);
  assert.deepEqual(result.rows, [{
    period: "2026-12-06", sessionsHeld: 2, eligibleRecords: 3, presentRecords: 1,
    absentRecords: 1, lateRecords: 1, excusedRecords: 0, attendanceRate: (2 / 3) * 100,
  }]);
  assert.deepEqual(result.regularVsRemedial.map(({ rate, sessions }) => [rate, sessions]), [[100, 1], [0, 1]]);
});

test("report shows a load failure when attendance or roster reads fail", async () => {
  for (const failedTable of ["session_attendance", "session_roster_entries"]) {
    globalThis.attendanceFixture = fixture(failedTable);
    const report = await loadReports("custom", dates);
    assert.equal(report.error, true);
    assert.deepEqual(report.rows, []);
  }
});

test("report includes attendance and roster rows beyond the first API page", async () => {
  globalThis.attendanceFixture = fixture(undefined, 205);
  const report = await loadReports("custom", dates);
  assert.equal(report.error, false);
  assert.equal(report.rows[0].eligibleRecords, 208);
  assert.equal(report.rows[0].presentRecords, 206);
});

test("student rows keep distinct group identity and exclude cancelled sessions and other groups", async () => {
  globalThis.attendanceFixture = fixture("student:", 0, tables => {
    for (const session_id of ["other", "cancelled"]) {
      tables.session_attendance.push({ session_id, student_id: "first", status: "absent", marked_at: "2026-12-19" });
    }
    tables.class_sessions.find(s => s.id === "cancelled").group_id = "b";
    tables.session_roster_entries.push({ session_id: "cancelled", student_id: "first" });
  });
  const filters = { customRange: dates, page: 1, pageSize: 10 };
  const result = await loadStudentList(filters);
  assert.deepEqual(result.students.map(s => [s.groupId, s.presentCount, s.absentCount]), [["a", 1, 0], ["b", 0, 1]]);
  const scoped = await loadStudentList({ ...filters, groupId: "b" });
  assert.deepEqual(scoped.students.map(s => [s.groupId, s.totalEligible, s.absentCount]), [["b", 1, 1]]);
});

test("frozen roster survives membership removal and Cairo midnight is half-open", async () => {
  globalThis.attendanceFixture = fixture(undefined, 0, tables => {
    tables.group_members.length = 0;
    tables.class_sessions[0].starts_at = "2026-12-05T22:00:00Z";
    tables.class_sessions.push({ ...tables.class_sessions[0], id: "after", starts_at: "2026-12-12T22:00:00Z" });
    tables.session_attendance = tables.session_attendance.filter(mark => mark.session_id !== "remedial");
  });
  const report = await loadReports("custom", dates);
  assert.equal(report.error, false);
  assert.equal(report.rows[0].sessionsHeld, 2);
  assert.equal(report.rows[0].eligibleRecords, 3);
  assert.equal(report.rows[0].absentRecords, 0);
  assert.equal(report.sessionsMissingAttendance, 1);
});

test("report discards partial results on later pages", async () => {
  for (const table of ["session_attendance", "session_roster_entries"]) {
    globalThis.attendanceFixture = fixture(table + ":later", 205);
    const report = await loadReports("custom", dates);
    assert.equal(report.error, true);
    assert.deepEqual(report.rows, []);
  }
});

test("PD-07 late counts as attended, unmarked does not count as absence", async () => {
  const {attendanceMetrics} = await import("../../src/features/attendance/lib/attendance-metrics.ts");
  assert.deepEqual(attendanceMetrics(6,1,1,10), {
    attended:7,marked:8,attendanceRate:87.5,absenceRate:12.5,completeness:80,
  });
  assert.equal(attendanceMetrics(0,0,0,2).attendanceRate,null);
  assert.equal(attendanceMetrics(0,0,0,0).completeness,null);
});

test("activity totals use the official rate and distinct recording completeness", async () => {
  const {activityAttendance} = await import("../../src/features/attendance/lib/attendance-metrics.ts");
  const totals = new Map([["attendance_present",6n],["attendance_late",1n],["attendance_absent",1n],
    ["attendance_unmarked",2n],["sessions_cancelled",20n],["lessons_completed",12n]]);
  assert.deepEqual(activityAttendance(totals), {
    attended:7,marked:8,attendanceRate:87.5,absenceRate:12.5,completeness:80,
  });
  assert.equal(activityAttendance(new Map()).completeness,null);
});
