import { AdminRules } from "@/features/attendance/admin-rules";
import { OperationHistory } from "@/features/teachers/operation-history";
import { getAccount } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AttendanceKPIGrid } from "@/features/attendance/components/AttendanceKPIGrid";
import { AttendanceSessionsTable } from "@/features/attendance/components/AttendanceSessionsTable";
import { AttendanceStudentsTable } from "@/features/attendance/components/AttendanceStudentsTable";
import { AttendanceTeachersTable } from "@/features/attendance/components/AttendanceTeachersTable";
import { AttendanceReportsPanel } from "@/features/attendance/components/AttendanceReportsPanel";
import { loadSessionList, summarizeAttendanceKPIs } from "@/features/attendance/lib/admin-attendance-data";
import { loadStudentList } from "@/features/attendance/lib/student-teacher-data";
import { loadTeacherList } from "@/features/attendance/lib/student-teacher-data";
import { loadReports } from "@/features/attendance/lib/reports-data";
import Link from "next/link";

const tabs = [
  { key: "rules", label: "قواعد الحضور والأعذار" },
  { key: "sessions", label: "الحصص" },
  { key: "students", label: "الطلاب" },
  { key: "teachers", label: "المدرسون" },
  { key: "reports", label: "التقارير" },
];
const periods = [
  { value: "today", label: "اليوم" },
  { value: "last7", label: "آخر 7 أيام" },
  { value: "last30", label: "آخر 30 يومًا" },
] as const;

export const dynamic = "force-dynamic";

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; tab?: string; period?: string; page?: string; q?: string; group?: string }>;
}) {
  const account = await getAccount();
  if (!account?.roles.some((r) => r === "admin" || r === "owner")) {
    redirect("/account");
  }

  const params = await searchParams;
  const tab = tabs.find((t) => t.key === params.tab)?.key ?? "sessions";
  const period = params.period === "today" || params.period === "last7" ? params.period : "last30";
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const group = typeof params.group === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(params.group)
    ? params.group : "";
  const filters = new URLSearchParams({ tab, period });
  if (search) filters.set("q", search);
  if (group) filters.set("group", group);
  const pageHref = `/admin/attendance?${filters}&page=`;
  const page = /^(?:[1-9]\d{0,2})$/.test(params.page ?? "")
    ? Math.max(1, Number(params.page))
    : 1;
  const pageSize = 20;

  const [reportsResult, sessionsResult, studentsResult, teachersResult] = await Promise.all([
    loadReports(period),
    tab === "sessions" ? loadSessionList({
      period,
      page,
      pageSize,
      search,
      groupId: group || undefined,
    }) : null,
    tab === "students" ? loadStudentList({
      groupId: group || undefined,
      period,
      page,
      pageSize,
      search,
    }) : null,
    tab === "teachers" ? loadTeacherList({
      period,
      page,
      pageSize,
    }) : null,
  ]);
  const kpisResult = summarizeAttendanceKPIs(reportsResult);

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

      {kpisResult.error ? <p role="alert" className="soft-card p-4">تعذر تحميل مؤشرات الحضور.</p> : <AttendanceKPIGrid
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
      />}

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
      <nav aria-label="نطاق تاريخ الحضور" className="flex flex-wrap gap-2">
        {periods.map(({ value, label }) => {
          const query = new URLSearchParams(filters);
          query.set("period", value);
          return <Link key={value} href={`/admin/attendance?${query}`}
            aria-current={period === value ? "page" : undefined}
            className="inline-flex min-h-11 items-center rounded-md border px-3 text-sm aria-[current=page]:bg-secondary">
            {label}
          </Link>;
        })}
      </nav>
      {(tab === "sessions" || tab === "students") && (
        <form action="/admin/attendance" method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="tab" value={tab} />
          <input type="hidden" name="period" value={period} />
          {group && <input type="hidden" name="group" value={group} />}
          <label className="grid gap-1">
            {tab === "sessions" ? "ابحث عن حصة" : "ابحث عن طالب"}
            <input className="field" type="search" name="q" defaultValue={search} maxLength={100} />
          </label>
          <button type="submit" className="min-h-11 rounded-md border px-3">بحث</button>
        </form>
      )}

      {sessionsResult && (
        <AttendanceSessionsTable
          sessions={sessionsResult.error ? [] : sessionsResult.sessions}
          total={sessionsResult.error ? 0 : sessionsResult.total}
          page={page}
          pageSize={pageSize}
          pageHref={pageHref}
          loading={false}
          error={sessionsResult.error || kpisResult.error}
        />
      )}

      {studentsResult && (
        <AttendanceStudentsTable
          period={period}
          students={studentsResult.error ? [] : studentsResult.students}
          total={studentsResult.error ? 0 : studentsResult.total}
          page={page}
          pageSize={pageSize}
          pageHref={pageHref}
          loading={false}
          error={studentsResult.error}
        />
      )}

      {teachersResult && (
        <AttendanceTeachersTable
          teachers={teachersResult.error ? [] : teachersResult.teachers}
          total={teachersResult.error ? 0 : teachersResult.total}
          page={page}
          pageSize={pageSize}
          pageHref={pageHref}
          loading={false}
          error={teachersResult.error}
        />
      )}

      {tab === "rules" && <>
        <AdminRules message={params.message} />
        <OperationHistory view="admin" kind="excuse" />
      </>}

      {tab === "reports" && (
        <AttendanceReportsPanel
          data={reportsResult}
        />
      )}
    </main>
  );
}

function cn(...classes: (string | undefined | null | boolean)[]): string {
  return classes.filter(Boolean).join(" ");
}
