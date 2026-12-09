import { getAccount } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AttendanceKPIGrid } from "@/features/attendance/components/AttendanceKPIGrid";
import { AttendanceSessionsTable } from "@/features/attendance/components/AttendanceSessionsTable";
import { AttendanceStudentsTable } from "@/features/attendance/components/AttendanceStudentsTable";
import { AttendanceTeachersTable } from "@/features/attendance/components/AttendanceTeachersTable";
import { AttendanceReportsPanel } from "@/features/attendance/components/AttendanceReportsPanel";
import { loadAttendanceKPIs } from "@/features/attendance/lib/admin-attendance-data";
import { loadSessionList } from "@/features/attendance/lib/admin-attendance-data";
import { loadStudentList } from "@/features/attendance/lib/student-teacher-data";
import { loadTeacherList } from "@/features/attendance/lib/student-teacher-data";
import { loadReports } from "@/features/attendance/lib/reports-data";
import type { AttendancePeriod } from "@/features/attendance/lib/admin-attendance-data";
import Link from "next/link";

const tabs = [
  { key: "sessions", label: "الحصص" },
  { key: "students", label: "الطلاب" },
  { key: "teachers", label: "المدرسون" },
  { key: "reports", label: "التقارير" },
];

export const dynamic = "force-dynamic";

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; period?: string; page?: string; q?: string; group?: string }>;
}) {
  const account = await getAccount();
  if (!account?.roles.some((r) => r === "admin" || r === "owner")) {
    redirect("/account");
  }

  const params = await searchParams;
  const tab = tabs.find((t) => t.key === params.tab)?.key ?? "sessions";
  const period = (params.period ?? "last30") as AttendancePeriod;
  const page = /^(?:[1-9]\d{0,2})$/.test(params.page ?? "")
    ? Math.max(1, Number(params.page))
    : 1;
  const pageSize = 20;

  const [kpisResult, sessionsResult] = await Promise.all([
    loadAttendanceKPIs(period),
    loadSessionList({
      period,
      page,
      pageSize,
      search: params.q ?? undefined,
      groupId: params.group ?? undefined,
    }),
  ]);

  const [studentsResult, teachersResult, reportsResult] = await Promise.all([
    loadStudentList({
      period,
      page,
      pageSize,
      search: params.q ?? undefined,
    }),
    loadTeacherList({
      period,
      page,
      pageSize,
    }),
    loadReports(period),
  ]);

  return (
    <main id="main-content" className="dashboard-width space-y-5 py-5" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">الحضور والغياب</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            متابعة حضور الطلاب وإدارة سجلات الحصص والتقارير
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/admin/schedule" className="min-h-11 inline-flex items-center rounded-md border border-border px-3 text-sm hover:bg-secondary">
            العودة إلى الجدول
          </Link>
        </div>
      </div>

      <AttendanceKPIGrid
        attendanceRate={kpisResult.error ? 0 : kpisResult.kpis.attendanceRate}
        absenceRate={kpisResult.error ? 0 : kpisResult.kpis.absenceRate}
        sessionsHeld={kpisResult.error ? 0 : kpisResult.kpis.sessionsHeld}
        sessionsMissingAttendance={
          kpisResult.error ? 0 : kpisResult.kpis.sessionsMissingAttendance
        }
        eligibleRecords={kpisResult.error ? 0 : kpisResult.kpis.eligibleRecords}
        presentRecords={kpisResult.error ? 0 : kpisResult.kpis.presentRecords}
        absentRecords={kpisResult.error ? 0 : kpisResult.kpis.absentRecords}
        lateRecords={kpisResult.error ? 0 : kpisResult.kpis.lateRecords}
        excusedRecords={kpisResult.error ? 0 : kpisResult.kpis.excusedRecords}
        unmarkedRecords={kpisResult.error ? 0 : kpisResult.kpis.unmarkedRecords}
      />

      <div className="flex gap-1 border-b border-border mb-4">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/admin/attendance?tab=${t.key}&period=${period}&page=1`}
            className={cn(
              "min-h-11 px-3 text-sm font-medium border-b-2 transition-colors",
              tab === t.key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-primary hover:bg-muted/50"
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {tab === "sessions" && (
        <AttendanceSessionsTable
          sessions={sessionsResult.error ? [] : sessionsResult.sessions}
          total={sessionsResult.error ? 0 : sessionsResult.total}
          page={page}
          pageSize={pageSize}
          loading={false}
          error={sessionsResult.error || kpisResult.error}
        />
      )}

      {tab === "students" && (
        <AttendanceStudentsTable
          students={studentsResult.error ? [] : studentsResult.students}
          total={studentsResult.error ? 0 : studentsResult.total}
          page={page}
          pageSize={pageSize}
          loading={false}
          error={studentsResult.error}
        />
      )}

      {tab === "teachers" && (
        <AttendanceTeachersTable
          teachers={teachersResult.error ? [] : teachersResult.teachers}
          total={teachersResult.error ? 0 : teachersResult.total}
          page={page}
          pageSize={pageSize}
          loading={false}
          error={teachersResult.error}
        />
      )}

      {tab === "reports" && (
        <AttendanceReportsPanel
          data={reportsResult.error
            ? {
                rows: [],
                trend: [],
                byStage: [],
                byTeacher: [],
                bySubject: [],
                regularVsRemedial: [],
                error: true,
              }
            : reportsResult}
          period={period}
        />
      )}
    </main>
  );
}

function cn(...classes: (string | undefined | null | boolean)[]): string {
  return classes.filter(Boolean).join(" ");
}