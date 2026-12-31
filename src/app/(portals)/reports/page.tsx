import { FilterForm } from "@/shared/components/ui/responsive-filters";
import {AdminToolbar} from "@/dashboards/admin/components/admin-records";
import {listWindow} from "@/dashboards/admin/components/admin-list-query";
import { activityAttendance, formatRate } from "@/features/attendance/lib/attendance-metrics";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { PrintReport } from "@/features/reporting/print-report";
import { activityTotals, reportingCsv, reportingPeriod, reportingRate, type ActivityRow } from "@/features/reporting/activity";

export const dynamic = "force-dynamic";

const labels: Record<string, string> = {
  exams_submitted: "الاختبارات المسلمة",
  exams_released_results: "النتائج المنشورة",
  exams_passed: "محاولات ناجحة",
  exams_failed: "محاولات غير ناجحة",
  exams_score_basis_points: "مجموع الدرجات المعيارية (نقاط أساس)",
  assignments_submitted: "الواجبات المسلمة",
  assignments_due: "الواجبات المستحقة للطلاب الحاليين",
  assignments_completed_on_time: "الواجبات المسلمة في الموعد",
  subscriptions_requested: "طلبات الاشتراك",
  subscriptions_renewal_requested: "طلبات التجديد",
  subscriptions_cancelled: "الاشتراكات الملغاة",
  subscriptions_activated: "الاشتراكات المفعلة",
  subscriptions_expired: "انتهاء الاشتراكات",
  progress_available_lessons: "الدروس المتاحة في المحتوى الحالي",
  progress_completed_lessons: "الدروس المكتملة حتى تاريخ التقرير",
  groups_created: "المجموعات المنشأة",
  registered_active: "المسجلون النشطون حاليا",
  registered_pending: "المسجلون قيد التفعيل",
  registered_disabled: "المسجلون المعطلون حاليا",
  exams_score_under_fifty: "درجات أقل من 50%",
  exams_score_fifty_to_sixty_nine: "درجات من 50% إلى أقل من 70%",
  exams_score_seventy_to_eighty_nine: "درجات من 70% إلى أقل من 90%",
  exams_score_ninety_to_hundred: "درجات 90% فأكثر",
  registered_current_student: "المسجلون الذين يحملون دور الطالب حاليا",
  registered_current_teacher: "المسجلون الذين يحملون دور المدرس حاليا",
  registered_accounts: "الحسابات المسجلة",
  attendance_present: "حضور",
  attendance_absent: "غياب",
  attendance_late: "تأخير",
  attendance_unmarked: "حضور غير مسجل",
  finance_net_collections: "صافي التحصيل",
  enrollments_created: "التسجيلات الجديدة",
  lessons_completed: "الدروس المكتملة",
  sessions_scheduled: "الجلسات المجدولة",
  sessions_completed: "الجلسات المكتملة",
  sessions_cancelled: "الجلسات الملغاة",
  cases_first_reply_count: "حالات تم الرد عليها",
  cases_first_reply_seconds: "إجمالي وقت الرد الأول (ثانية)",
  cases_first_resolution_count: "حالات تم حلها",
  cases_first_resolution_seconds: "إجمالي وقت الحل الأول (ثانية)",
  cases_new: "الحالات الجديدة",
  "cases_in-progress": "الحالات قيد العمل",
  cases_resolved: "الحالات المغلقة",
  teacher_applications_pending: "طلبات التدريس قيد المراجعة",
  teacher_applications_accepted: "طلبات التدريس المقبولة",
  teacher_applications_rejected: "طلبات التدريس المرفوضة",
  finance_collection: "التحصيل النقدي",
  finance_refund: "المبالغ المستردة",
  finance_discount: "الخصومات",
  finance_earning: "مستحقات المدرسين",
  finance_earning_adjustment: "تسويات مستحقات المدرسين",
  finance_payout: "مدفوعات المدرسين",
  finance_expense: "المصروفات التشغيلية",
  finance_revenue_recognized: "الإيراد المعترف به",
};

const domains = {
  executive: { label: "الحسابات", prefixes: ["registered_"] },
  academic: { label: "التعليم", prefixes: ["enrollments_", "lessons_", "attendance_", "sessions_", "exams_", "assignments_", "progress_", "groups_"] },
  operations: { label: "العمليات", prefixes: ["cases_", "teacher_applications_"] },
  finance: { label: "المالية", prefixes: ["finance_", "subscriptions_"] },
};

type Query = { size?:string; domain?: string; from?: string; until?: string; course?: string; group?: string; grade?: string; stage?: string; subject?: string; teacher?: string; metric?: string; page?: string };


export default async function ReportsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const [account, client, query] = await Promise.all([getAccount(), sessionClient(), searchParams]);
  if (!account) redirect("/login?next=%2Freports");
  if (account.roles.includes("teacher") && !account.roles.some(role => role !== "teacher")) redirect("/teacher");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", dateStyle: "short" }).format(new Date());
  const period = reportingPeriod(query.from, query.until, today);
  const course = query.course || undefined;
  const group = query.group || undefined;
  const teacher = query.teacher || undefined;
  const grade = query.grade || undefined;
  const subject = query.subject || undefined;
  const stage = query.stage || undefined;
  const validDimensions = [grade, subject, stage].every((value) => !value || /^[a-z0-9_-]{1,80}$/i.test(value));
  const validFilters = validDimensions && [course, group, teacher].every((value) => !value || /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value));
  const args = { p_course: course, p_group: group, p_teacher: teacher, p_grade: grade, p_subject: subject, p_stage: stage };
  const result = period && validFilters && client
    ? await Promise.all([
        client.rpc("reporting_activity", { ...args, p_from: period.from, p_until: period.until }),
        client.rpc("reporting_activity", { ...args, p_from: period.previousFrom, p_until: period.from }),
      ])
    : null;
  const selectedDomain = Object.entries(domains).find(([key]) => key === query.domain)?.[1];
  const inDomain = ({ metric }: ActivityRow) => !selectedDomain || selectedDomain.prefixes.some((prefix) => metric.startsWith(prefix));
  const rows: ActivityRow[] = (result?.[0].data ?? []).filter(inDomain);
  const previous = activityTotals((result?.[1].data ?? []).filter(inDomain));
  const totals = activityTotals(rows);
  const comparisons = [
    ["معدل النجاح", "exams_passed", "exams_released_results", BigInt(1)],
    ["متوسط الدرجات", "exams_score_basis_points", "exams_released_results", BigInt(10000)],
    ["التسليم في الموعد", "assignments_completed_on_time", "assignments_due", BigInt(1)],
    ["تقدم التعلم", "progress_completed_lessons", "progress_available_lessons", BigInt(1)],
  ] as const;
  const comparisonCards: { label: string; current: string | null; previous: string | null }[] = comparisons.map(([label, numerator, denominator, unit]) => ({
    label, current: reportingRate(totals, numerator, denominator, unit), previous: reportingRate(previous, numerator, denominator, unit),
  }));
  const attendance = activityAttendance(totals);
  const priorAttendance = activityAttendance(previous);
  for (const [label, key] of [["الحضور شامل التأخير", "attendanceRate"], ["اكتمال تسجيل الحضور", "completeness"]] as const) {
    comparisonCards.push({
      label,
      current: attendance[key] === null ? null : formatRate(attendance[key]),
      previous: priorAttendance[key] === null ? null : formatRate(priorAttendance[key]),
    });
  }
  const filtered = query.metric ? rows.filter(({ metric }) => metric === query.metric) : rows;
  const admin=account.roles.includes("admin");
  const pageSize=admin?listWindow(query).size:50;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.max(1, Math.min(Number.parseInt(query.page ?? "1", 10) || 1, pages));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const chart = visible.slice().reverse();
  const maximum = chart.reduce((max, entry) => Math.max(max, Math.abs(Number(entry.amount))), 0);
  const failed = !result || result.some((response) => response.error);
  const link = (search: Record<string, string>) => {
    const params = new URLSearchParams(Object.entries(query).filter((pair): pair is [string, string] => typeof pair[1] === "string"));
    for (const [key, value] of Object.entries(search)) params.set(key, value);
    return `/reports?${params}`;
  };

  return <main id="main-content" className="dashboard-width space-y-5 py-6" dir="rtl">
    <h1 className="text-2xl font-bold">تقارير النشاط</h1>
    <FilterForm keys={["domain","from","until","course","group","teacher","grade","subject","stage"]} className="soft-card flex flex-wrap items-end gap-3 p-4 print:hidden">
      <label>مجال التقرير <select name="domain" defaultValue={query.domain ?? ""} className="field">
        <option value="">جميع المجالات</option>
        {Object.entries(domains).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>من <input name="from" type="date" required defaultValue={query.from ?? period?.from} className="field" /></label>
      <label>إلى (غير شامل) <input name="until" type="date" required defaultValue={query.until ?? period?.until} className="field" /></label>
      <label>معرف المقرر <input name="course" dir="ltr" defaultValue={course} className="field" /></label>
      <label>معرف المجموعة <input name="group" dir="ltr" defaultValue={group} className="field" /></label>
      {[
        ["teacher", "معرف المدرس", teacher],
        ["grade", "الصف", grade],
        ["subject", "المادة", subject],
        ["stage", "المرحلة", stage],
      ].map(([name, label, value]) => <label key={name}>{label} <input name={name} dir="ltr" defaultValue={value} className="field" /></label>)}
      <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">عرض التقرير</button>
    </FilterForm>
    {failed ? <p role="alert">{!period || !validFilters ? "تحقق من المقرر والفترة. الحد الأقصى ٩٣ يوماً." : "تعذر تحميل التقرير. تحقق من صلاحياتك وحاول مرة أخرى."}</p> :
      <>
        <div className="flex items-center justify-between gap-3">
          <p dir="ltr">{period?.from} / {period?.until}</p>
          <PrintReport />
        </div>
        {rows.length === 0 && <p>لا توجد سجلات متاحة في الفترة المحددة.</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {comparisonCards.filter(({ current, previous }) => current || previous).map(({ label, current, previous }) =>
            <article className="soft-card space-y-2 p-4" key={label}>
              <h2 className="font-semibold">{label}</h2>
              <p className="text-2xl tabular-nums">{current ?? "—"}</p>
              <p className="text-sm text-muted-foreground">الفترة السابقة {previous ?? "—"}</p>
            </article>
          )}
          {[...new Set([...totals.keys(), ...previous.keys()])].map((metric) =>
            <article className="soft-card space-y-2 p-4" key={metric}>
              <h2 className="font-semibold"><Link href={link({ metric, page: "1" })}>{labels[metric] ?? metric}</Link></h2>
              <p className="text-2xl tabular-nums">{totals.get(metric)?.toString() ?? "—"}</p>
              <p className="text-sm text-muted-foreground">الفترة السابقة {previous.get(metric)?.toString() ?? "—"}</p>
              {metric.startsWith("finance_") && <p className="text-xs">القيمة بالقروش</p>}
            </article>
          )}
        </div>
        {query.metric && <Link href={link({ metric: "", page: "1" })}>عرض جميع المؤشرات</Link>}
        {visible.length > 0 && <section className="soft-card space-y-4 p-4">
          <h2 className="font-semibold">التفاصيل اليومية</h2>
          {query.metric && <ol className="space-y-2">
            {chart.map(({ day, amount }) => <li key={day} className="grid grid-cols-3 gap-2">
              <time dateTime={day}>{day}</time>
              <meter className="w-full" min={0} max={maximum || 1} value={Math.abs(Number(amount))} aria-label={day} />
              <span>{amount}</span>
            </li>)}
          </ol>}
          {admin&&<AdminToolbar total={filtered.length}/>}
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="نتائج التقرير">
            <table className="w-full text-start">
              <thead><tr><th scope="col">التاريخ</th><th scope="col">المؤشر</th><th scope="col">القيمة</th></tr></thead>
              <tbody>{visible.map(({ day, metric, amount }) =>
                <tr key={`${day}:${metric}`} className="border-t"><td>{day}</td><td>{labels[metric] ?? metric}</td><td>{amount}</td></tr>
              )}</tbody>
            </table>
          </div>
          <a download="liveschool-report.csv" className="underline print:hidden"
            href={`data:text/csv;charset=utf-8,${encodeURIComponent("\uFEFF" + reportingCsv(visible))}`}>تنزيل الصفحة CSV</a>
          <nav aria-label="صفحات التقرير" className="flex gap-4 print:hidden">
            {page > 1 && <Link href={link({ page: String(page - 1) })}>السابق</Link>}
            <span>{page} / {pages}</span>
            {page < pages && <Link href={link({ page: String(page + 1) })}>التالي</Link>}
          </nav>
        </section>}
      </>}
  </main>;
}
