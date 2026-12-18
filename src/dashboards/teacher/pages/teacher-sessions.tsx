import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { cairoSessionInput } from "@/features/sessions/session-time";
import { teacherDate, teacherSessionPage, teacherSessions } from "@/features/sessions/teacher-sessions";
import { calendarWeekStart, shiftCalendarDate } from "@/dashboards/shared/calendar-data";
import { TeacherWeek } from "../components/teacher-week";

export type TeacherSessionQuery = Promise<{ date?: string; page?: string; filter?: string }>;

export async function TeacherSessions({ searchParams, calendar = false }: {
  searchParams: TeacherSessionQuery; calendar?: boolean;
}) {
  const [account, query] = await Promise.all([getAccount(), searchParams]);
  if (!account?.roles.includes("teacher")) redirect("/account");
  const client = await sessionClient();
  const now = new Date();
  const today = cairoSessionInput(now).slice(0, 10);
  const date = teacherDate(query.date, today);
  const start = calendarWeekStart(date);
  const page = teacherSessionPage(query.page);
  const filters = [["upcoming", "الجارية والقادمة"], ["current", "الآن"], ["today", "اليوم"], ["completed", "المكتملة"], ["cancelled", "الملغاة"], ["all", "الكل"]];
  const filter = filters.find(([id]) => id === query.filter)?.[0] ?? "upcoming";
  const scope = calendar ? { start, end: shiftCalendarDate(start, 7) } : { page, filter, day: today };
  const result = client && await teacherSessions(client, { id: account.user.id, name: account.name }, scope, now);
  const link = "inline-flex min-h-11 items-center text-sm font-semibold text-primary underline";
  return <main id="main-content" className="dashboard-width space-y-4 py-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{calendar ? "الجدول الأسبوعي" : "الحصص والاجتماعات"}</h1>
      <Link className={link} href={calendar ? "/teacher/sessions" : "/teacher/schedule"}>
        {calendar ? "الحصص الحالية والقادمة" : "عرض الجدول الأسبوعي"}
      </Link>
    </header>
    {!result ? <p role="alert" className="soft-card p-5">تعذّر تحميل الحصص. حاول مرة أخرى.</p>
      : calendar ? <TeacherWeek date={date} today={today} lessons={result.lessons} /> : <>
        <nav aria-label="تصفية الحصص" className="flex flex-wrap gap-2">
          {filters.map(([id, label]) => <Link key={id} aria-current={filter === id ? "page" : undefined}
            href={"/teacher/sessions?filter=" + id} className="inline-flex min-h-11 items-center rounded-lg border px-3 aria-current:bg-primary aria-current:text-white">{label}</Link>)}
        </nav>
        <p className="text-sm text-muted-foreground">المواعيد بتوقيت القاهرة. يتاح الدخول أثناء موعد الحصة.</p>
        {result.lessons.length ? <ol className="grid gap-3 sm:grid-cols-2">
          {result.lessons.map(lesson => <li key={lesson.id} className="soft-card min-w-0 space-y-2 break-words p-4">
            <h2 className="font-bold">{lesson.title}</h2>
            <p>{lesson.groupName} · {lesson.status === "cancelled" ? "ملغاة" : lesson.status === "completed" ? "مكتملة" : lesson.joinPath ? "جارية" : lesson.elapsed ? "انتهى الموعد دون تأكيد الإكمال" : "مجدولة"}</p>
            <p><bdi dir="ltr">{lesson.date} · {lesson.time}</bdi> · {lesson.duration} دقيقة</p>
            {lesson.joinPath && <Link href={lesson.joinPath} prefetch={false} className={link}>تحقّق من إمكانية الانضمام</Link>}
          </li>)}
        </ol> : <p role="status" className="soft-card p-5">{page === 1 ? "لا توجد حصص مطابقة." : "لا توجد حصص في هذه الصفحة."}</p>}
        {(page > 1 || result.more) && <nav aria-label="صفحات الحصص" className="flex gap-4">
          {page > 1 && <Link href={`/teacher/sessions?filter=${filter}&page=${page - 1}`} className={link}>السابق</Link>}
          {result.more && <Link href={`/teacher/sessions?filter=${filter}&page=${page + 1}`} className={link}>التالي</Link>}
        </nav>}
      </>}
  </main>;
}
