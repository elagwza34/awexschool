import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { teacherSessionPage, teacherSessions } from "@/features/sessions/teacher-sessions";
import { TeacherServiceReport, type ServiceFilters } from "@/features/reporting/teacher-service-report";
import { isUuid } from "@/features/attendance/attendance-data";

const tabs = [["overview","نظرة عامة"],["students","الطلاب"],["sessions","الحصص"],["attendance","الحضور"],["assessments","التقييمات"],["messages","التواصل"]];
const link = "inline-flex min-h-11 items-center text-primary underline";
export type GroupQuery = ServiceFilters & { group?: string; tab?: string; page?: string };

export async function GroupDetail({ query }: { query: GroupQuery }) {
  const account = await getAccount();
  const db = ownerClient();
  const actor = await sessionClient();
  const id = query.group;
  if (!account?.roles.includes("teacher") || typeof id !== "string" || !isUuid(id)) notFound();
  const unavailable = <p role="alert" className="soft-card p-4">تعذّر تحميل بيانات المجموعة.</p>;
  if (!db || !actor) return unavailable;
  const group = await db.from("learning_groups")
    .select("id,name,active,capacity,course_id,courses(title,subjects(name)),group_members(count)")
    .eq("teacher_id",account.user.id).eq("id",id).maybeSingle()
    .overrideTypes<{id:string;name:string;active:boolean;capacity:number;course_id:string;courses:{title:string;subjects:{name:string}|null}|null;group_members:{count:number}[]},{merge:false}>();
  if (group.error) return unavailable;
  const row = group.data;
  if (!row || row.id !== id) notFound();
  const tab = row.active ? tabs.find(([key]) => key === query.tab)?.[0] ?? "overview" : "overview";
  const base = "/teacher/groups?group=" + id + "&tab=";
  const page = teacherSessionPage(query.page);
  const offset = (page-1)*25;
  const [members, progress, sessions, homework, threads] = await Promise.all([
    tab === "students" ? db.from("group_members").select("student_id,profiles!inner(display_name,status,account_roles!inner(role_code)),learning_groups!inner(teacher_id,active)")
      .eq("group_id",id).eq("profiles.status","active").eq("profiles.account_roles.role_code","student")
      .eq("learning_groups.teacher_id",account.user.id).eq("learning_groups.active",true)
      .order("student_id").range(offset,offset+25) : null,
    tab === "students" ? actor.rpc("read_lesson_progress",{p_portal:"teacher"}) : null,
    ["sessions","attendance"].includes(tab) ? teacherSessions(actor,{id:account.user.id,name:account.name},{page,group:id,filter:tab==="sessions"?"all":"completed"},new Date()) : null,
    tab === "assessments" ? db.from("course_assignments").select("id,title,due_on,archived_at,learning_groups!inner(teacher_id,active)")
      .eq("group_id",id).eq("course_id",row.course_id).eq("learning_groups.teacher_id",account.user.id).eq("learning_groups.active",true)
      .order("created_at",{ascending:false}).order("id").range(offset,offset+25) : null,
    tab === "messages" ? actor.from("chat_threads").select("id").eq("group_id",id).maybeSingle() : null,
  ]);
  const more = sessions?.more || (members?.data?.length ?? 0)>25 || (homework?.data?.length ?? 0)>25;
  return <main id="main-content" className="dashboard-width space-y-4 py-5">
    <Link className={link} href="/teacher/groups">كل المجموعات</Link>
    <h1 className="text-2xl font-bold">{row.name}</h1>
    {row.active && <nav aria-label="تفاصيل المجموعة" className="flex gap-3 overflow-x-auto whitespace-nowrap">
      {tabs.map(([key,title]) => <Link key={key} className={link+" aria-current:font-bold"} aria-current={tab===key?"page":undefined} href={base+key}>{title}</Link>)}
    </nav>}
    {tab === "overview" && <article className="soft-card space-y-2 p-5">
      <h2 className="font-bold">{row.courses?.title} · {row.courses?.subjects?.name}</h2>
      <p>المدرس · {account.name}</p><p>{row.active?"نشطة":"غير نشطة"} · عدد الطلاب {row.group_members?.[0]?.count ?? "—"} من {row.capacity}</p>
    </article>}
    {tab === "students" && <TeacherServiceReport group={id} filters={query} />}
    {members && !query.learner && <h2 className="text-lg font-bold">تقدم المقرر طوال فترة الاشتراك</h2>}
    {members && !query.learner && (members.error ? unavailable : !members.data?.length ? <p>لا يوجد طلاب نشطون هنا.</p> :
      members.data.slice(0,25).map(m => {
        const student = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
        const item = !progress?.error && Array.isArray(progress?.data) && progress.data.find(r => r.student_id===m.student_id && r.course_id===row.course_id);
        return <article className="soft-card p-4" key={m.student_id}><h2 className="font-bold">{student?.display_name}</h2>
          <p>{item ? "الدروس المكتملة "+item.completed_lessons+" من "+item.total_lessons : "تقدم المقرر غير متاح"}</p></article>;
      }))}
    {["sessions","attendance"].includes(tab) && (!sessions ? unavailable : !sessions.lessons.length ? <p>لا توجد حصص مطابقة.</p> :
      sessions.lessons.map(item => <article className="soft-card p-4" key={item.id}>
        <h2 className="font-bold">{item.title}</h2><p><bdi>{item.date} · {item.time}</bdi> · {item.status==="cancelled"?"ملغاة":item.status==="completed"?"مكتملة":item.joinPath?"جارية":item.elapsed?"انتهى الموعد دون تأكيد الإكمال":"مجدولة"}</p>
        {item.status==="completed" && <Link className={link} href={"/teacher/attendance?session="+item.id}>مراجعة سجل الحضور</Link>}
        {item.joinPath && <Link prefetch={false} className={link} href={item.joinPath}>تحقّق من إمكانية الانضمام</Link>}
      </article>))}
    {tab==="assessments" && <div className="grid gap-3">
      <Link className={link} href="/exam-management">الاختبارات والتصحيح</Link>
      <Link className={link} href="/teacher/assignments">إدارة الواجبات</Link>
      {homework?.error ? unavailable : !homework?.data?.length ? <p>لا توجد واجبات خاصة بهذه المجموعة.</p> :
        homework.data.slice(0,25).map(task => <Link className={link} key={task.id} href={"/teacher/reviews?assignment="+task.id}>{task.title} · مراجعة التسليمات</Link>)}
    </div>}
    {tab==="messages" && <div className="grid gap-2">
      {threads?.error ? unavailable : threads?.data && <Link className={link} href={"/messages?thread="+threads.data.id}>محادثة المجموعة</Link>}
      <Link className={link} href="/messages">المحادثات المتاحة</Link>
    </div>}
    {(page>1 || more) && <nav className="flex gap-4">
      {page>1 && <Link className={link} href={base+tab+"&page="+(page-1)}>السابق</Link>}
      {more && <Link className={link} href={base+tab+"&page="+(page+1)}>التالي</Link>}
    </nav>}
  </main>;
}
