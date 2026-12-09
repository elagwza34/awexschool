"use client";

import Link from "next/link";
import { AttendanceStatusBadge } from "./AttendanceStatusBadge";
import { cn } from "@/shared/utils/class-names";

export interface SessionRow {
  id: string;
  title: string;
  groupName: string | null;
  courseTitle: string | null;
  teacherName: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  eligibleCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  unmarkedCount: number;
  submitted: boolean;
  submittedBy: string | null;
  submittedAt: string | null;
  attendanceStatus: string;
}

export interface AttendanceSessionsTableProps {
  sessions: SessionRow[];
  total: number;
  page: number;
  pageSize: number;
  onPageChange?: (page: number) => void;
  loading?: boolean;
  error?: boolean;
}

function formatDate(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleDateString("ar-EG", {
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Cairo",
    });
  } catch {
    return isoString;
  }
}

export function AttendanceSessionsTable({
  sessions,
  total,
  page,
  pageSize,
  onPageChange,
  loading,
  error,
}: AttendanceSessionsTableProps) {
  const totalPages = Math.ceil(total / pageSize);

  if (loading) {
    return (
      <div className="soft-card p-8 text-center">
        <p className="text-sm text-muted-foreground">جارٍ تحميل الحصص...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="soft-card p-8 text-center">
        <p role="alert" className="text-sm font-semibold text-destructive">
          تعذر تحميل الحصص. برجاء المحاولة مرة أخرى.
        </p>
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <div className="soft-card p-8 text-center">
        <p className="text-sm text-muted-foreground">لا توجد حصص مطابقة للفلترة المحددة.</p>
      </div>
    );
  }

  return (
    <section className="soft-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse border border-border">
          <caption className="sr-only">جدول الحصص وسجلات الحضور</caption>
          <thead className="border-b bg-muted/50 text-[11px] text-muted-foreground uppercase tracking-wider">
            <tr>
              <th scope="col" className="text-right p-3">اسم الحصة</th>
              <th scope="col" className="text-right p-3">المادة / الصف</th>
              <th scope="col" className="text-right p-3">المجموعة</th>
              <th scope="col" className="text-right p-3">المدرس</th>
              <th scope="col" className="text-right p-3">التاريخ والوقت</th>
              <th scope="col" className="text-center p-3">المستحقون</th>
              <th scope="col" className="text-center p-3">حاضر</th>
              <th scope="col" className="text-center p-3">غائب</th>
              <th scope="col" className="text-center p-3">متأخر</th>
              <th scope="col" className="text-center p-3">حالة التسجيل</th>
              <th scope="col" className="text-center p-3">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sessions.map((session) => (
              <tr key={session.id} className="border-b border-border hover:bg-muted/50 group">
                <td className="p-3">
                  <Link
                    href={`/admin/attendance/sessions/${session.id}`}
                    className="font-semibold text-primary underline hover:no-underline"
                  >
                    {session.title}
                  </Link>
                </td>
                <td className="p-3 text-[11px] text-muted-foreground">
                  {session.courseTitle ?? "غير محدد"} / {session.status}
                </td>
                <td className="p-3 text-[11px]">{session.groupName ?? "غير محدد"}</td>
                <td className="p-3 text-[11px]">{session.teacherName ?? "غير محدد"}</td>
                <td className="p-3 text-[11px] text-muted-foreground">{formatDate(session.startsAt)}</td>
                <td className="text-center p-3 tabular-nums">{session.eligibleCount}</td>
                <td className="text-center p-3 tabular-nums text-[#3d6b35]">{session.presentCount}</td>
                <td className="text-center p-3 tabular-nums text-[#8f2d2d]">{session.absentCount}</td>
                <td className="text-center p-3 tabular-nums text-[#8a6d1b]">{session.lateCount}</td>
                <td className="text-center p-3">
                  <AttendanceStatusBadge status={session.attendanceStatus} />
                </td>
                <td className="text-center p-3">
                  <div className="flex items-center justify-center gap-1">
                    <Link
                      href={`/admin/attendance/sessions/${session.id}`}
                      className="min-h-10 min-w-10 flex items-center justify-center rounded-md border border-border text-[10px] text-primary hover:bg-primary hover:text-white transition-colors"
                      title="عرض التفاصيل"
                      aria-label={`عرض تفاصيل ${session.title}`}
                    >
                      عرض
                    </Link>
                  </div>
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