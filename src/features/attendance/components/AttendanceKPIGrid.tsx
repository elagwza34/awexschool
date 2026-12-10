"use client";

import { AttendanceKPICard } from "./AttendanceKPICard";

export interface AttendanceKPIGridProps {
  attendanceRate: number;
  absenceRate: number;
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
  return (
    <div
      className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      role="region"
      aria-label="بطاقات مؤشرات الأداء"
    >
      <AttendanceKPICard
        label="نسبة الحضور"
        value={eligibleRecords > 0 ? attendanceRate.toFixed(1) + "%" : "—"}
        note={eligibleRecords > 0 ? `${presentRecords} من ${eligibleRecords}` : "لا توجد بيانات"}
        tone="نسبة الحضور"
      />
      <AttendanceKPICard
        label="نسبة الغياب"
        value={eligibleRecords > 0 ? absenceRate.toFixed(1) + "%" : "—"}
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
        label="حصص لم يُسجل حضورها"
        value={sessionsMissingAttendance}
        note={eligibleRecords > 0 ? `${unmarkedRecords} سجل غير مسجل` : "لا توجد سجلات مؤهلة"}
        tone="حصص لم يُسجل حضورها"
      />
    </div>
  );
}
