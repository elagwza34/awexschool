"use client";

import { attendanceMetrics, formatRate } from "../lib/attendance-metrics";
import type { ReportData } from "../lib/reports-data";

export function AttendanceReportsPanel({ data }: { data: ReportData }) {
  if (data.error) {
    return (
      <div className="soft-card p-8 text-center">
        <p role="alert" className="text-sm font-semibold text-destructive">
          تعذر تحميل بيانات التقارير. برجاء المحاولة مرة أخرى.
        </p>
      </div>
    );
  }

  if (data.rows.length === 0) {
    return (
      <div className="soft-card p-8 text-center">
        <p className="text-sm text-muted-foreground">لا توجد بيانات تقارير للفترة المختارة.</p>
      </div>
    );
  }

  const totals = data.rows.reduce(
    (acc, row) => ({
      sessionsHeld: acc.sessionsHeld + row.sessionsHeld,
      eligibleRecords: acc.eligibleRecords + row.eligibleRecords,
      presentRecords: acc.presentRecords + row.presentRecords,
      absentRecords: acc.absentRecords + row.absentRecords,
      lateRecords: acc.lateRecords + row.lateRecords,
      excusedRecords: acc.excusedRecords + row.excusedRecords,
    }),
    {
      sessionsHeld: 0,
      eligibleRecords: 0,
      presentRecords: 0,
      absentRecords: 0,
      lateRecords: 0,
      excusedRecords: 0,
    }
  );

  const totalsRate = attendanceMetrics(totals.presentRecords, totals.lateRecords, totals.absentRecords, totals.eligibleRecords);

  return (
    <section className="soft-card overflow-hidden space-y-4">
      <section aria-labelledby="attendance-cohort-title" className="space-y-2">
        <h2 id="attendance-cohort-title" className="font-semibold">الحصص المنتظمة والتقوية</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {data.regularVsRemedial.map(({ type, rate, sessions }) => (
            <li key={type} className="rounded-xl border border-border p-3">
              <p className="font-semibold">{type}</p>
              <p>{sessions} حصة منعقدة · {rate === null ? "لا توجد سجلات مؤهلة" : `${rate.toFixed(1)}%`}</p>
            </li>
          ))}
        </ul>
      </section>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="p-3 rounded-xl border border-border bg-[#d8e6cf]/40">
          <p className="text-[10px] font-semibold text-[#3d6b35]">نسبة الحضور الإجمالية</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#3d6b35]">
            {formatRate(totalsRate.attendanceRate)}
            <span className="block text-sm">اكتمال التسجيل {formatRate(totalsRate.completeness)}</span>
          </p>
        </div>
        <div className="p-3 rounded-xl border border-border bg-[#e3f2fd]/40">
          <p className="text-[10px] font-semibold text-[#1d4ed8]">الحصص المنعقدة</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#1d4ed8]">
            {totals.sessionsHeld}
          </p>
        </div>
        <div className="p-3 rounded-xl border border-border bg-[#fbeaea]/40">
          <p className="text-[10px] font-semibold text-[#8f2d2d]">السجلات المؤهلة</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#8f2d2d]">
            {totals.eligibleRecords}
          </p>
        </div>
        <div className="p-3 rounded-xl border border-border bg-[#fffbeb]/40">
          <p className="text-[10px] font-semibold text-[#8a6d1b]">الغيابات المسجلة</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#8a6d1b]">
            {totals.absentRecords}
          </p>
        </div>
      </div>
      <div className="overflow-x-auto" role="region" tabIndex={0} aria-label="تقرير الحضور">
        <table className="w-full text-sm border-collapse border border-border">
          <caption className="sr-only">جدول التقارير الإجمالية للحضور والغياب</caption>
          <thead className="border-b bg-muted/50 text-[11px] text-muted-foreground uppercase tracking-wider">
            <tr>
              <th scope="col" className="text-right p-3">الفترة</th>
              <th scope="col" className="text-center p-3">الحصص المنعقدة</th>
              <th scope="col" className="text-center p-3">المؤهلة</th>
              <th scope="col" className="text-center p-3">حاضر</th>
              <th scope="col" className="text-center p-3">غائب</th>
              <th scope="col" className="text-center p-3">متأخر</th>
              <th scope="col" className="text-center p-3">معذر</th>
              <th scope="col" className="text-center p-3">نسبة الحضور</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.rows.map((row) => (
              <tr key={row.period} className="border-b border-border hover:bg-muted/50">
                <td className="p-3 font-semibold">{row.period}</td>
                <td className="text-center p-3 tabular-nums">{row.sessionsHeld}</td>
                <td className="text-center p-3 tabular-nums">{row.eligibleRecords}</td>
                <td className="text-center p-3 tabular-nums text-[#3d6b35]">{row.presentRecords}</td>
                <td className="text-center p-3 tabular-nums text-[#8f2d2d]">{row.absentRecords}</td>
                <td className="text-center p-3 tabular-nums text-[#8a6d1b]">{row.lateRecords}</td>
                <td className="text-center p-3 tabular-nums text-[#1d4ed8]">{row.excusedRecords}</td>
                <td className="text-center p-3 tabular-nums font-semibold">
                  {formatRate(row.attendanceRate)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
