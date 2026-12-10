const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
});
const dayMs = 86_400_000;

export type AttendancePeriod = "today" | "last7" | "last30" | "custom";
export type DateRange = { from: string; to: string };

export function cairoDay(date: Date) {
  return calendar.format(date);
}

export function shiftAttendanceDay(day: string, days: number) {
  return new Date(Date.parse(day + "T00:00:00Z") + days * dayMs).toISOString().slice(0, 10);
}

export function cairoDayStart(day: string) {
  const midnightUtc = Date.parse(day + "T00:00:00Z");
  let lower = midnightUtc - dayMs;
  let upper = midnightUtc + dayMs;
  while (lower < upper) {
    const middle = Math.floor((lower + upper) / 2);
    if (cairoDay(new Date(middle)) < day) lower = middle + 1;
    else upper = middle;
  }
  return new Date(lower).toISOString();
}

export function resolveDateRange(period: AttendancePeriod, custom?: DateRange, now = new Date()): DateRange {
  const to = cairoDay(now);
  if (period === "custom" && custom &&
      [custom.from, custom.to].every((day) =>
        /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && shiftAttendanceDay(day, 0) === day
      ) && custom.from <= custom.to) return custom;
  const days = period === "last7" ? 6 : period === "last30" ? 29 : 0;
  return { from: shiftAttendanceDay(to, -days), to };
}

export function attendanceQueryBounds(from: string, to: string) {
  return { start: cairoDayStart(from), end: cairoDayStart(shiftAttendanceDay(to, 1)) };
}
