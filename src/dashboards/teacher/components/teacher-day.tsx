import Link from "next/link";
import { sessionClient } from "@/lib/supabase/server";
import { teacherSessions } from "@/features/sessions/teacher-sessions";
import { cairoSessionInput } from "@/features/sessions/session-time";
import { attendanceMetrics, formatRate } from "@/features/attendance/lib/attendance-metrics";
import { egpMinor } from "@/features/finance/money";
import { statementTotals } from "@/features/finance/teacher-statement";
import { PortalMetrics } from "@/shared/components/layout/portal-metrics";

type Summary = { students: number; groups: number; classes: number; exams: number; grading: number; present: number; late: number; absent: number };

export async function TeacherDay({ teacher }: { teacher: { id: string; name: string } }) {
  const client = await sessionClient();
  if (!client) return <p role="alert">تعذّر تحميل ملخص اليوم.</p>;
  const now = new Date();
  const day = cairoSessionInput(now).slice(0,10);
  const [summary, today, upcoming, earnings, editions, progress] = await Promise.all([
    client.rpc("teacher_work_summary"),
    teacherSessions(client,teacher,{ page: 1, filter: "today", day },now),
    teacherSessions(client,teacher,{ page: 1 },now),
    client.rpc("teacher_earning_entries"),
    client.from("course_editions").select("id,title,state,revision").eq("author_id",teacher.id)
      .in("state",["review","rejected","approved"]).order("revision",{ascending:false}).limit(4),
    client.rpc("read_lesson_progress",{p_portal:"teacher"}),
  ]);
  const stats: Summary | null = !summary.error && typeof summary.data?.students === "number" ? summary.data : null;
  const rate = stats && attendanceMetrics(stats.present,stats.late,stats.absent,0).attendanceRate;
  const balance = !earnings.error && Array.isArray(earnings.data) ? statementTotals(earnings.data) : null;
  const next = upcoming?.lessons[0];
  const activity = !progress.error && Array.isArray(progress.data) ? progress.data : null;
  const latest = activity?.filter(row => row.last_completed_at).sort((a,b) => Date.parse(b.last_completed_at)-Date.parse(a.last_completed_at)).slice(0,3);
  return <section className="space-y-4" aria-label="يوم التدريس">
    <div className="grid gap-3 md:grid-cols-2">
      <article className="rounded-2xl bg-primary p-5 text-primary-foreground">
        <h2 className="text-sm">{next?.joinPath ? "الحصة الجارية" : "الحصة القادمة"}</h2>
        {!upcoming ? <p>تعذّر تحميل الحصص.</p> : !next ? <p>لا توجد حصص قادمة.</p> : <>
          <h3 className="my-2 text-xl font-bold">{next.title}</h3>
          <p>{next.groupName} · <bdi>{next.date} · {next.time}</bdi> بتوقيت القاهرة</p>
        </>}
        <Link href={next?.joinPath ?? "/teacher/sessions"} prefetch={false} className="mt-2 inline-flex min-h-11 items-center underline">{next?.joinPath ? "تحقّق من إمكانية الانضمام" : "عرض الحصص"}</Link>
      </article>
      <article className="soft-card p-4">
        <h2 className="font-bold">جدول اليوم بتوقيت القاهرة</h2>
        {!today ? <p role="alert">تعذّر تحميل الجدول.</p> : today.lessons.length ? today.lessons.slice(0,4).map(item =>
          <p key={item.id} className="py-1"><bdi>{item.time}</bdi> · {item.title}{item.status === "cancelled" ? " · ملغاة" : ""}</p>) : <p>لا توجد حصص اليوم.</p>}
        <Link className="inline-flex min-h-11 items-center text-primary underline" href="/teacher/sessions?filter=today">عرض اليوم كاملًا</Link>
      </article>
    </div>
    {!stats && <p role="status">إحصائيات التكليفات غير متاحة حاليًا.</p>}
    <PortalMetrics items={[
      { label:"الطلاب المسندون دون تكرار", value:stats?.students ?? null },
      { label:"مجموعات نشطة", value:stats?.groups ?? null },
      { label:"فصول تقوية نشطة ومجدولة", value:stats?.classes ?? null },
      { label:"حصص اليوم بجميع الحالات", value:today && !today.more ? today.lessons.length : null },
      { label:"تسليمات تنتظر المراجعة", value:stats?.grading ?? null },
      { label:"اختبارات مجموعاتي القادمة", value:stats?.exams ?? null },
    ]} />
    <div className="grid gap-3 md:grid-cols-2">
      <article className="soft-card p-4">
        <h2 className="font-bold">المتابعة الأكاديمية</h2>
        <p>الحضور المسجّل في الحصص المكتملة · {formatRate(rate)}</p>
        <p>مرات التأخير ضمن الحضور · {stats?.late ?? "—"}</p>
        <Link href="/teacher/reviews" className="inline-flex min-h-11 items-center text-primary underline">مراجعة التسليمات</Link>
        <h3 className="font-semibold">آخر إنجازات الدروس</h3>
        {!latest ? <p>التقدم غير متاح.</p> : !latest.length ? <p>لا توجد إنجازات مسجلة.</p> :
          latest.map(row => <p key={row.course_id + row.student_id}>{row.student_name} · {row.course_title} · {row.completed_lessons} من {row.total_lessons}</p>)}
      </article>
      <article className="soft-card p-4">
        <h2 className="font-bold">متابعة نسخ المقررات</h2>
        {editions.error ? <p>حالة النسخ غير متاحة.</p> : !editions.data?.length ? <p>لا توجد قرارات أو مراجعات معلّقة.</p> :
          editions.data.map(item => <p key={item.id}>{item.title} · {item.state === "review" ? "قيد المراجعة" : item.state === "approved" ? "بانتظار التسعير" : "مطلوب تعديل"}</p>)}
        <Link href="/teacher/courses" className="inline-flex min-h-11 items-center text-primary underline">إدارة النسخ</Link>
        <h3 className="font-semibold">المتاح من اتفاقيات التدريس</h3>
        <Link href="/teacher/finance" className="inline-flex min-h-11 items-center text-primary underline">{balance ? egpMinor(balance.available) : "الكشف غير متاح"}</Link>
      </article>
    </div>
  </section>;
}
