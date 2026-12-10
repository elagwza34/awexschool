import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/supabase/server") {
      return { url: "data:text/javascript,export const ownerClient = () => globalThis.attendanceFixture;", shortCircuit: true };
    }
    if (specifier === "./attendance-period" || specifier === "./embedded-relation") {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});

const { loadReports } = await import("../../src/features/attendance/lib/reports-data.ts");
const dates = { from: "2026-12-06", to: "2026-12-12" };

function fixture(failedTable, extraRecords = 0) {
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
    class_sessions: sessions,
    session_attendance: records,
    session_roster_entries: records.filter(({ student_id }) => student_id !== "unrelated"),
  };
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
        range(start, end) { rows = rows.slice(start, end + 1); return query; },
        then(resolve, reject) {
          return Promise.resolve({ data: rows, error: table === failedTable }).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

test("report derives weekly totals and class comparison from held-session rosters", async () => {
  globalThis.attendanceFixture = fixture();
  const result = await loadReports("custom", dates);
  assert.equal(result.error, false);
  assert.deepEqual(result.rows, [{
    period: "2026-12-06", sessionsHeld: 2, eligibleRecords: 3, presentRecords: 1,
    absentRecords: 1, lateRecords: 1, excusedRecords: 0, attendanceRate: (1 / 3) * 100,
  }]);
  assert.deepEqual(result.regularVsRemedial.map(({ rate, sessions }) => [rate, sessions]), [[50, 1], [0, 1]]);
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
