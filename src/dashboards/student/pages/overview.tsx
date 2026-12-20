import {upcomingAssignments} from "@/features/assignments/student-tasks";
import {attendanceSummary} from "@/features/attendance/student-summary";
import {cairoSessionInput} from "@/features/sessions/session-time";
import Link from "next/link";
import { studentContext, studentCourses, studentSchedule } from "@/features/enrollments/student-study";
import { StudyPage } from "../study-list";
import { Courses, Sessions } from "./study";

export default async function StudentOverview() {
  const context = await studentContext();
  const now = new Date();
  const [courses,sessions,tasks,attendance] = await Promise.all([
    studentCourses(context),studentSchedule(context,now),upcomingAssignments(),
    context.db?.from("session_attendance").select("status,class_sessions!inner(status)").eq("student_id",context.id)
      .eq("class_sessions.status","completed").order("marked_at",{ascending:false}).limit(100)
  ]);
  const today=cairoSessionInput(now).slice(0,10);
  const stats=[
    ["مقررات نشطة",courses?.length,"/student/courses"],
    ["حصص متبقية اليوم",sessions?.filter(s=>s.status==="scheduled" && cairoSessionInput(new Date(s.starts_at)).startsWith(today)).length,"/student/schedule"],
    ["واجبات مطلوبة",tasks?.length,"/student/assessments"],
    ["الحضور المؤقت",attendance?.data?attendanceSummary(attendance.data).percent:null,"/student/attendance"]
  ] as const;
  const next = sessions?.filter(s=>s.status==="scheduled").slice(0,2) ?? null;
  return <StudyPage title="لوحة الطالب" href="/student/subscriptions" label="الحجز والاشتراكات">
    <section className="rounded-2xl bg-emerald-950 p-6 text-white">
      <h2 className="text-xl font-bold">أهلًا، {context.name}</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label,value,href])=><Link key={href} className="rounded-xl bg-white/10 p-3 hover:bg-white/20" href={href}>
          <span className="text-sm">{label}</span><strong className="mt-1 block text-xl">{value??"غير متاح"}</strong>
        </Link>)}
      </div>
    </section>
    <h2 className="flex items-center justify-between text-xl font-bold">أقرب الحصص<Link className="py-3 text-sm text-primary underline" href="/student/schedule">الجدول كاملًا</Link></h2>
    <Sessions rows={next} now={now.getTime()}/>
    <h2 className="text-xl font-bold">واجبات مطلوبة</h2>
    {!tasks?<p role="alert">تعذر تحميل الواجبات.</p>:tasks.length?tasks.map(t=>
      <Link key={t.id} className="soft-card flex flex-wrap justify-between gap-2 p-4" href={"/student/assessments?assignment="+t.id}>
        <strong>{t.title}</strong><span>{t.due_on??"بدون موعد محدد"}</span>
      </Link>):<p className="soft-card p-5">ليس لديك واجبات مطلوبة حاليًا.</p>}
    <h2 className="text-xl font-bold">مقرراتي</h2>
    <Courses rows={courses}/>
  </StudyPage>;
}
