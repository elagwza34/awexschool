"use client";

import { attendanceMetrics, formatRate } from "../lib/attendance-metrics";
import { AttendanceKPICard } from "./AttendanceKPICard";

export interface AttendanceKPIGridProps {
  attendanceRate: number | null;
  absenceRate: number | null;
  sessionsHeld: number;
  sessionsMissingAttendance: number;
  eligibleRecords: number;
  presentRecords: number;
  absentRecords: number;
  lateRecords: number;
  excusedRecords: number;
  unmarkedRecords: number;
}

export function AttendanceKPIGrid({
  attendanceRate,
  absenceRate,
  sessionsHeld,
  sessionsMissingAttendance,
  eligibleRecords,
  presentRecords,
  absentRecords,
  lateRecords,
  excusedRecords,
  unmarkedRecords,
}: AttendanceKPIGridProps) {
  const totals = attendanceMetrics(presentRecords, lateRecords, absentRecords, eligibleRecords);
  return (
    <div
      className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      role="region"
      aria-label="بطاقات مؤشرات الأداء"
    >
      <AttendanceKPICard
        label="نسبة الحضور"
        value={formatRate(attendanceRate)}
        note={eligibleRecords > 0 ? `${totals.attended} من ${totals.marked} مسجل · منهم ${lateRecords} متأخر` : "لا توجد بيانات"}
        tone="نسبة الحضور"
      />
      <AttendanceKPICard
        label="نسبة الغياب"
        value={formatRate(absenceRate)}
        note={eligibleRecords > 0 ? `${absentRecords} غائب · ${lateRecords} متأخر · ${excusedRecords} معذور` : "لا توجد بيانات"}
        tone="نسبة الغياب"
      />
      <AttendanceKPICard
        label="الحصص المنعقدة"
        value={sessionsHeld}
        note="حصص تمت أو جرت داخل الفترة"
        tone="الحصص المنعقدة"
      />
      <AttendanceKPICard
        label="حصص غير مكتملة التسجيل"
        value={sessionsMissingAttendance}
        note={eligibleRecords > 0 ? `اكتمال التسجيل ${formatRate(totals.completeness)} · ${unmarkedRecords} غير مسجل` : "لا توجد سجلات مؤهلة"}
        tone="حصص غير مكتملة التسجيل"
      />
    </div>
  );
}
