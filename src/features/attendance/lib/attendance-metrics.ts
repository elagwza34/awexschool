// PD-07. Only explicit marks count. Excuses remain outside the rate pending policy.
export const attendanceMetric = {
  id: "attendance.confirmed",
  version: 1,
  source: "session_roster_entries + session_attendance on completed class_sessions",
  timeZone: "Africa/Cairo",
} as const;

export function percentage(numerator: number, denominator: number) {
  return denominator > 0 ? (numerator / denominator) * 100 : null;
}

export function attendanceMetrics(present: number, late: number, absent: number, eligible: number) {
  const attended = present + late;
  const marked = attended + absent;
  return {
    attended, marked,
    attendanceRate: percentage(attended, marked),
    absenceRate: percentage(absent, marked),
    completeness: percentage(marked, eligible),
  };
}

export function formatRate(value: number | null) {
  return value === null ? "غير متاح" : value.toFixed(1) + "%";
}

export function activityAttendance(totals: ReadonlyMap<string, bigint>) {
  const count = (status: string) => Number(totals.get("attendance_" + status) ?? BigInt(0));
  const present = count("present");
  const late = count("late");
  const absent = count("absent");
  return attendanceMetrics(present, late, absent, present + late + absent + count("unmarked") + count("excused"));
}
