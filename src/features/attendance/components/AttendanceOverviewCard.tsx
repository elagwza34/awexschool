import Link from "next/link";
import { loadAttendanceKPIs } from "@/features/attendance/lib/admin-attendance-data";
import type { AttendancePeriod } from "@/features/attendance/lib/admin-attendance-data";

export default async function AttendanceOverviewCard() {
  const { kpis, error } = await loadAttendanceKPIs("last7");

  return (
    <section className="soft-card p-4">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">الحضور والغياب</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            متابعة سريعة لسجلات الحضور خلال آخر 7 أيام
          </p>
        </div>
        <Link
          href="/admin/attendance"
          className="min-h-10 inline-flex items-center gap-2 rounded-md border border-border px-2 py-1 text-xs text-primary hover:bg-secondary hover:text-primary-foreground"
        >
          عرض التفاصيل
          <span className="size-3.5">→</span>
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="p-3 rounded-xl border border-border bg-[#d8e6cf]/40">
          <p className="text-[10px] font-semibold text-[#3d6b35]">نسبة الحضور</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#3d6b35]">
            {error ? "–" : kpis.attendanceRate.toFixed(1)}%
          </p>
        </div>
        <div className="p-3 rounded-xl border border-border bg-[#fbeaea]/40">
          <p className="text-[10px] font-semibold text-[#8f2d2d]">الحصص بانتظار التسجيل</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#8f2d2d]">
            {error ? "–" : kpis.sessionsMissingAttendance}
          </p>
        </div>
        <div className="p-3 rounded-xl border border-border bg-[#e3f2fd]/40">
          <p className="text-[10px] font-semibold text-[#1d4ed8]">الحصص المنعقدة</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#1d4ed8]">
            {error ? "–" : kpis.sessionsHeld}
          </p>
        </div>
      </div>
    </section>
  );
}