"use client";

import Link from "next/link";
import { cn } from "@/shared/utils/class-names";

export interface TeacherTableRow {
  teacherId: string;
  teacherName: string;
  subjectName: string | null;
  groupsCount: number;
  sessionsHeld: number;
  submittedRecords: number;
  pendingRecords: number;
  complianceRate: number;
  lastSubmission: string | null;
}

export interface AttendanceTeachersTableProps {
  teachers: TeacherTableRow[];
  total: number;
  page: number;
  pageSize: number;
  onPageChange?: (page: number) => void;
  loading?: boolean;
  error?: boolean;
}

export function AttendanceTeachersTable({
  teachers,
  total,
  page,
  pageSize,
  onPageChange,
  loading,
  error,
}: AttendanceTeachersTableProps) {
  const totalPages = Math.ceil(total / pageSize);

  if (loading) {
    return (
      <div className="soft-card p-8 text-center">
        <p className="text-sm text-muted-foreground">جارٍ تحميل بيانات المدرسين...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="soft-card p-8 text-center">
        <p role="alert" className="text-sm font-semibold text-destructive">
          تعذر تحميل بيانات المدرسين. برجاء المحاولة مرة أخرى.
        </p>
      </div>
    );
  }

  if (teachers.length === 0) {
    return (
      <div className="soft-card p-8 text-center">
        <p className="text-sm text-muted-foreground">لا توجد نتائج مطابقة للفلترة المحددة.</p>
      </div>
    );
  }

  return (
    <section className="soft-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse border border-border">
          <caption className="sr-only">جدول التزام المدرسين بتسجيل الحضور</caption>
          <thead className="border-b bg-muted/50 text-[11px] text-muted-foreground uppercase tracking-wider">
            <tr>
              <th scope="col" className="text-right p-3">اسم المدرس</th>
              <th scope="col" className="text-right p-3">المادة</th>
              <th scope="col" className="text-center p-3">المجموعات</th>
              <th scope="col" className="text-center p-3">الحصص المنعقدة</th>
              <th scope="col" className="text-center p-3">مكتملة</th>
              <th scope="col" className="text-center p-3">معلقة</th>
              <th scope="col" className="text-center p-3">نسبة الالتزام</th>
              <th scope="col" className="text-center p-3">آخر تسجيل</th>
              <th scope="col" className="text-center p-3">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {teachers.map((teacher) => (
              <tr key={teacher.teacherId} className="border-b border-border hover:bg-muted/50">
                <td className="p-3 font-semibold">{teacher.teacherName}</td>
                <td className="p-3 text-[11px] text-muted-foreground">{teacher.subjectName ?? "—"}</td>
                <td className="text-center p-3 tabular-nums">{teacher.groupsCount}</td>
                <td className="text-center p-3 tabular-nums">{teacher.sessionsHeld}</td>
                <td className="text-center p-3 tabular-nums text-[#3d6b35]">{teacher.submittedRecords}</td>
                <td className="text-center p-3 tabular-nums text-[#8a6d1b]">{teacher.pendingRecords}</td>
                <td className="text-center p-3">
                  <div className="flex items-center justify-center gap-1">
                    <span className="text-[11px] font-bold tabular-nums">{teacher.complianceRate.toFixed(1)}%</span>
                    <div className="h-1 w-8 rounded-full overflow-hidden bg-[#e5e7eb]">
                      <div className="h-full" style={{ width: `${Math.max(0, Math.min(100, teacher.complianceRate))}%`, backgroundColor: teacher.complianceRate >= 80 ? "#4ade80" : teacher.complianceRate >= 60 ? "#facc15" : "#f87171" }} />
                    </div>
                  </div>
                </td>
                <td className="text-center p-3 text-[11px] text-muted-foreground">{teacher.lastSubmission ? (
                    <span>{new Date(teacher.lastSubmission).toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" })}</span>
                  ) : "—"}</td>
                <td className="text-center p-3">
                  <Link
                    href={`/admin/attendance/teachers/${teacher.teacherId}`}
                    className="min-h-10 min-w-10 flex items-center justify-center rounded-md border border-border text-[10px] text-primary hover:bg-primary hover:text-white transition-colors"
                    title="عرض تفاصيل المدرس"
                    aria-label={`عرض تفاصيل ${teacher.teacherName}`}
                  >
                    عرض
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
              <button
                onClick={() => onPageChange?.(page - 1)}
                className="min-h-10 min-w-10 flex items-center justify-center rounded-md border border-border px-2 text-sm hover:bg-secondary disabled:opacity-50 disabled:pointer-events-none"
                disabled={page <= 1}
              >
                السابق
              </button>
            )}
            {page < totalPages && (
              <button
                onClick={() => onPageChange?.(page + 1)}
                className="min-h-10 min-w-10 flex items-center justify-center rounded-md border border-border px-2 text-sm hover:bg-secondary disabled:opacity-50 disabled:pointer-events-none"
                disabled={page >= totalPages}
              >
                التالي
              </button>
            )}
          </div>
        </nav>
      )}
    </section>
  );
}