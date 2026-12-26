"use client";

import Link from "next/link";

export interface StudentTableRow {
  groupId: string;
  studentId: string;
  studentName: string;
  stageName: string | null;
  gradeName: string | null;
  groupName: string | null;
  totalEligible: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  unmarkedCount: number;
  attendanceRate: number | null;
  lastAttendance: string | null;
  repeatedAbsence: boolean;
}

export interface AttendanceStudentsTableProps {
  students: StudentTableRow[];
  total: number;
  page: number;
  pageSize: number;
  period: string;
  pageHref: string;
  loading?: boolean;
  error?: boolean;
}

export function AttendanceStudentsTable({
  students,
  total,
  page,
  pageSize,
  period,
  pageHref,
  loading,
  error,
}: AttendanceStudentsTableProps) {
  const totalPages = Math.ceil(total / pageSize);

  if (loading) {
    return (
      <div className="soft-card p-8 text-center">
        <p className="text-sm text-muted-foreground">جارٍ تحميل بيانات الطلاب...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="soft-card p-8 text-center">
        <p role="alert" className="text-sm font-semibold text-destructive">
          تعذر تحميل بيانات الطلاب. برجاء المحاولة مرة أخرى.
        </p>
      </div>
    );
  }

  if (students.length === 0) {
    return (
      <div className="soft-card p-8 text-center">
        <p className="text-sm text-muted-foreground">لا توجد نتائج مطابقة للفلترة المحددة.</p>
      </div>
    );
  }

  return (
    <section className="soft-card overflow-hidden">
      <div className="overflow-x-auto" role="region" tabIndex={0} aria-label="الطلاب">
        <table data-actions="" className="w-full text-sm border-collapse border border-border">
          <caption className="sr-only">جدول حضور الطلاب حسب النسب</caption>
          <thead className="border-b bg-muted/50 text-[11px] text-muted-foreground uppercase tracking-wider">
            <tr>
              <th scope="col" className="text-right p-3">اسم الطالب</th>
              <th scope="col" className="text-right p-3">المرحلة / الصف</th>
              <th scope="col" className="text-right p-3">المجموعة</th>
              <th scope="col" className="text-center p-3">المستحق</th>
              <th scope="col" className="text-center p-3">حاضر</th>
              <th scope="col" className="text-center p-3">غائب</th>
              <th scope="col" className="text-center p-3">متأخر</th>
              <th scope="col" className="text-center p-3">غير مسجل</th>
              <th scope="col" className="text-center p-3">نسبة الحضور</th>
              <th scope="col" className="text-center p-3">آخر حضور</th>
              <th scope="col" className="text-center p-3">تنبيه</th>
              <th scope="col" className="text-center p-3">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {students.map((student) => (
              <tr
                key={student.groupId + ":" + student.studentId}
                className={`border-b border-border hover:bg-muted/50 ${student.repeatedAbsence ? "bg-[#fbeaea]/30" : ""}`}
              >
                <td className="p-3 font-semibold">{student.studentName}</td>
                <td className="p-3 text-[11px] text-muted-foreground">
                  {student.stageName ?? "—"} / {student.gradeName ?? "—"}
                </td>
                <td className="p-3 text-[11px]">{student.groupName ?? "—"}</td>
                <td className="text-center p-3 tabular-nums">{student.totalEligible}</td>
                <td className="text-center p-3 tabular-nums text-[#3d6b35]">{student.presentCount}</td>
                <td className="text-center p-3 tabular-nums text-[#8f2d2d]">{student.absentCount}</td>
                <td className="text-center p-3 tabular-nums text-[#8a6d1b]">{student.lateCount}</td>
                <td className="text-center p-3 tabular-nums">{student.unmarkedCount}</td>
                <td className="text-center p-3">
                  {student.attendanceRate === null ? "غير متاح" : (<div className="flex items-center justify-center gap-1">
                    <span className="text-[11px] font-bold tabular-nums">{student.attendanceRate.toFixed(1)}%</span>
                    <div className="h-1 w-8 rounded-full overflow-hidden bg-[#e5e7eb]" title={`نسبة الحضور: ${student.attendanceRate.toFixed(1)}%`}>
                      <div className="h-full" style={{ width: `${Math.max(0, Math.min(100, student.attendanceRate))}%`, backgroundColor: student.attendanceRate >= 80 ? "#4ade80" : student.attendanceRate >= 60 ? "#facc15" : "#f87171" }} />
                    </div>
                  </div>)}
                </td>
                <td className="text-center p-3 text-[11px] text-muted-foreground">{student.lastAttendance ? (
                    <span>{new Date(student.lastAttendance).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" })}</span>
                  ) : "—"}</td>
                <td className="text-center p-3">{student.repeatedAbsence ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#fbeaea] text-[#8f2d2d] border border-[#e7bdbc]">⚠ تكرار غياب</span>
                  ) : (
                    <span className="text-[10px] text-muted-foreground">طبيعي</span>
                  )}</td>
                <td className="text-center p-3">
                  <Link
                    href={{ pathname: "/admin/attendance", query: { tab: "sessions", group: student.groupId, period } }}
                    className="min-h-10 min-w-10 flex items-center justify-center rounded-md border border-border text-[10px] text-primary hover:bg-primary hover:text-white transition-colors"
                    title="عرض حصص المجموعة"
                    aria-label={`عرض حصص مجموعة ${student.groupName} للطالب ${student.studentName}`}
                  >
                    حصص المجموعة
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <nav className="flex items-center justify-between gap-2 p-3 border-t border-border">
          <div className="text-xs text-muted-foreground">
            الصفحات {page} من {totalPages} · إجمالي {total} سجل
          </div>
          <div className="flex items-center gap-1">
            {page > 1 && (
              <Link
                href={pageHref + (page - 1)}
                className="min-h-10 min-w-10 flex items-center justify-center rounded-md border border-border px-2 text-sm hover:bg-secondary disabled:opacity-50 disabled:pointer-events-none"
              >
                السابق
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={pageHref + (page + 1)}
                className="min-h-10 min-w-10 flex items-center justify-center rounded-md border border-border px-2 text-sm hover:bg-secondary disabled:opacity-50 disabled:pointer-events-none"
              >
                التالي
              </Link>
            )}
          </div>
        </nav>
      )}
    </section>
  );
}