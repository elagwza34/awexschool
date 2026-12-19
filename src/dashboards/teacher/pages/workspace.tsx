import Link from "next/link";
import { OperationForm } from "@/features/teachers/operation-form";
import { TeacherAssessments } from "@/features/exams/teacher-assessments";
import { OperationHistory } from "@/features/teachers/operation-history";
import { followupReasons, type LearningRecord } from "@/features/teachers/followup";
import { TeacherReview } from "@/features/attendance/teacher-review";
import { SessionRequests, SessionChange, FinishSession } from "@/features/sessions/session-requests";
import { ReportExport } from "@/features/teachers/report-export";
import { TeacherAgreements } from "@/features/finance/teacher-agreements";
import { TransferStatement } from "@/features/finance/transfer-statement";
import { EditionWorkspace } from "@/features/catalog/edition-workspace";
import {Evaluations} from "@/features/remedial-classes/evaluations";
import { TeacherProposal } from "@/features/remedial-classes/teacher-proposal";
import { TeacherJoin } from "@/features/integrations/meetings/teacher-join";
import { redirect } from "next/navigation";
import { CalendarDays, BookOpen, Users, Clock, CircleCheck } from "lucide-react";
import { teacherNavigation } from "@/features/auth/teacher-sections";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { MessageWorkspace } from "@/features/messaging/message-workspace";
import { conversationSelection } from "@/features/messaging/conversation-link";
import { attendanceRate, dailySchedule, timestamp, localDate, money, outstanding, groupContext, groupSchedule,
  reportPeriod, sessionPhase, earningTotals, type TeacherData, type Earning } from "@/features/teachers/workspace";
import { publishHomework,reviewHomework } from "@/features/teachers/workspace-actions";

export type Query = {thread?:string;ticket?:string;result?:string;group?:string;room?:string;session?:string;day?:string;task?:string;from?:string;to?:string;
  assess?:string;bank?:string;version?:string;attempt?:string;status?:string};
type Section = typeof teacherNavigation[number]["id"];
const card="soft-card min-w-0 space-y-2 break-words p-5";
const action="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4";
const empty=<p className={card}>لا توجد سجلات في هذا النطاق حاليًا.</p>;
const unavailable=<p role="alert" className={card}>تعذر تحميل البيانات. أعد المحاولة أو تواصل مع الدعم.</p>;
const states:Record<string,string>={published:"منشور",draft:"مسودة",pending:"قيد المراجعة",active:"نشط",scheduled:"مجدولة",completed:"مكتملة",cancelled:"ملغاة",archived:"مؤرشف",rejected:"مرفوض"};
const grid="grid gap-4 md:grid-cols-2 xl:grid-cols-3";
const today=()=>localDate(new Date());

function Overview({data,entries}:{data:TeacherData;entries:Earning[]|null}) {
  const {summary:m}=data;
  const now=new Date();
  const {next,today:lessons}=dailySchedule(data.sessions,now);
  const balances=entries?earningTotals(entries):null;
  const metrics=[
    ["طلاب نشطون",m.students,"progress",Users],["مقررات من تأليفي",data.courses.length,"courses",BookOpen],
    ["مجموعات نشطة",m.groups,"groups",Users],["تقوية نشطة",data.classes.filter(c=>c.status==="active").length,"remedial-classes",BookOpen],
    ["حصص اليوم",lessons.length,"sessions",CalendarDays],["الحضور المسجل",attendanceRate(m),"attendance",CircleCheck],
    ["بانتظار التصحيح",m.grading,"assignments",Clock],["اختبارات قادمة",m.exams,"assignments",CalendarDays],
    ["مستحقات قيد المراجعة",balances?money(balances.pending):"تعذر التحميل","finance",Clock],
    ["معتمد متاح للتسوية",balances?money(balances.available):"تعذر التحميل","finance",CircleCheck],
    ["محجوز للصرف",balances?money(balances.reserved):"تعذر التحميل","finance",Clock],
    ["مصروف فعليًا",balances?money(balances.paid):"تعذر التحميل","finance",CircleCheck],
  ] as const;
  return <>
    <section className="space-y-3 rounded-2xl bg-[#103e35] p-6 text-white">
      <h2 className="flex items-center gap-2 font-bold"><CalendarDays aria-hidden size={20}/>الحصة الأقرب</h2>
      {next?<><h3 className="text-xl font-bold">{next.title} · {next.service}</h3>
        <p>{timestamp(next.starts_at)} — {timestamp(next.ends_at)}</p>
        {Date.parse(next.starts_at)-now.getTime()<=900000?<TeacherJoin session={next.id}/>:<p>يفتح الانضمام قبل البداية بربع ساعة.</p>}</>:<p>لا توجد حصص قادمة في جدولك.</p>}
      <Link className="inline-flex min-h-11 items-center underline" href="/teacher/sessions">عرض الجدول</Link>
    </section>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{metrics.map(([label,value,path,Icon])=>
      <Link key={label} className={card+" hover:shadow-md"} href={"/teacher/"+path}>
        <Icon aria-hidden size={19} className="text-primary"/><span className="block text-sm">{label}</span>
        <strong className="block text-xl">{value}</strong>
      </Link>)}</div>
  </>;
}

async function Report({data,query}:{data:TeacherData;query:Query}) {
  const group=data.groups.find(g=>g.id===query.group);
  const room=data.classes.find(r=>r.id===query.room);
  if(!query.group&&!query.room) return <div className={grid}>
    {[...data.groups,...data.classes].map(s=><Link key={s.id} className={card} href={"/teacher/progress?"+("starts_on" in s?"room":"group")+"="+s.id}>{s.name}</Link>)}
    {!data.groups.length&&!data.classes.length&&empty}</div>;
  if(!group===!room || (query.group&&query.room)) return <p role="alert">هذا التقرير غير متاح لحسابك.</p>;
  const period=reportPeriod(query.from,query.to);
  const filter=<form className="flex flex-wrap items-end gap-3 print:hidden">
    <input type="hidden" name={group?"group":"room"} value={group?.id??room?.id}/>
    <label>من تاريخ<input className="field" type="date" name="from" max={today()} defaultValue={period?.start??query.from} required/></label>
    <label>إلى تاريخ<input className="field" type="date" name="to" max={today()} defaultValue={period?.end??query.to} required/></label>
    <button className={action}>عرض التقرير</button>
    <Link className={action} href={"/teacher/progress?"+(group?"group="+group.id:"room="+room?.id)}>آخر ٣٠ يومًا</Link>
  </form>;
  if(!period) return <>{filter}<p role="alert">اختر فترة صحيحة حتى اليوم بحد أقصى ٩٣ يومًا.</p></>;
  const title=(group?.name??room?.name)+" · "+period.start+" — "+period.end;
  const client=await sessionClient();
  const [res,rules]=await Promise.all([client?.rpc("teacher_service_report",{p_group:group?.id??null,p_class:room?.id??null,
    p_from:period.start,p_until:period.until}),client?.rpc("followup_rules")]);
  const service=group?.id??room?.id;
  if(!Array.isArray(res?.data)) return <>{filter}{unavailable}</>;
  return <>{filter}<h2 className="font-bold">{title}</h2>
    {!res.data.length&&empty}
    {res.data.length>0&&<ReportExport title={title} group={group?.id} room={room?.id}
      start={period.start} until={period.until}/>}
    <div className={grid}>{res.data.map((row:LearningRecord&{name:string;id:string})=>
      <article className={card} key={row.id}><h3 className="font-bold">{row.name}</h3>
        <p>الحضور {attendanceRate(row)} · التأخير {row.late} · الغياب {row.absent}</p>
        {row.eligible>row.late+row.present+row.absent&&<p>توجد حالات غير محسوبة في النسبة.</p>}
        {followupReasons(row,rules?.data??{}).map((reason,index)=><p key={index} className="font-semibold">متابعة مقترحة · {reason}</p>)}
        {group&&<p>واجبات مسلّمة {row.submitted} من {row.due}</p>}
        {row.grades?.map((g,i)=><p key={i}>{g.title} · {g.score} من {g.maximum}</p>)}
        <OperationForm resource={service} student={row.id}/>
      </article>)}</div>
    <OperationHistory view="teacher" resource={service}/></>;
}

async function Reviews({task,group}:{task:string;group?:string}) {
  const rows=await (await sessionClient())?.rpc("teacher_homework_responses",{p_task:task});
  if(!rows||rows.error) return unavailable;
  if(!rows.data?.length) return <p>لا توجد تسليمات متاحة للمراجعة.</p>;
  return rows.data.map((row:{student:string;name:string;response:string;feedback:string|null})=>
    <form key={row.student} action={reviewHomework} className="grid gap-3 border-t pt-3">
      <input type="hidden" name="task" value={task}/>
      {group&&<input type="hidden" name="contextGroup" value={group}/>}
      <input type="hidden" name="student" value={row.student}/>
      <h3 className="font-semibold">{row.name}</h3>
      <p className="whitespace-pre-wrap">{row.response}</p>
      <label>تعليق التصحيح<textarea required className="field" name="feedback" maxLength={5000} defaultValue={row.feedback??""}/></label>
      <button className={action}>حفظ التعليق للطالب</button>
    </form>);
}

async function Academic({section,data,query}:{section:Section;data:TeacherData;query:Query}) {
  if(section==="progress") return <Report data={data} query={query}/>;
  if(section==="courses") return <><EditionWorkspace/>
    {!!data.courses.length&&<details><summary className={action}>فهرس المقررات وحالة النشر</summary>
      {data.courses.map(c=><p key={c.id}>{c.title} · {states[c.status]??"غير مصنف"}</p>)}</details>}</>;
  if(section==="groups") return <div className={grid}>{!data.groups.length&&empty}
    {data.groups.map(group=><article key={group.id} className={card}>
      <h2 className="font-bold">{group.name}</h2>
      {group.course_title&&<p>{group.course_title}</p>}
      {group.member_count!=null&&<>
        <p>{groupSchedule(group)}</p>
        <p>عدد الطلاب {group.member_count} من {group.capacity}</p>
        <div className="flex flex-wrap gap-2">
          <Link className={action} href={"/teacher/sessions?group="+group.id}>حصص المجموعة</Link>
          <Link className={action} href={"/teacher/attendance?group="+group.id}>سجل الحضور</Link>
          <Link className={action} href={"/teacher/assignments?group="+group.id}>الواجبات والاختبارات</Link>
        </div>
      </>}
      <Link className={action} href={"/teacher/progress?group="+group.id}>تقدم الطلاب</Link>
    </article>)}</div>;
  if(section==="remedial") return <><TeacherProposal result={query.result}/><Evaluations view="teacher"/><div className={grid}>
    {!data.classes.length&&empty}{data.classes.map(r=><article key={r.id} className={card}>
      <h2 className="font-bold">{r.name}</h2><p>{states[r.status]} · {r.starts_on} — {r.ends_on}</p>
      <Link className={action} href={"/teacher/progress?room="+r.id}>تقدم الطلاب</Link>
    </article>)}</div></>;
  if(query.group) {
    const scoped=groupContext(data,query.group);
    if(!scoped) return <p role="alert">المجموعة غير متاحة لحسابك.</p>;
    data=scoped;
  }
  const context=query.group&&<div className="flex flex-wrap items-center gap-3">
    <h2 className="font-bold">{data.groups[0].name} · {data.groups[0].course_title}</h2>
    <Link className={action} href="/teacher/groups">العودة لمجموعاتي</Link>
  </div>;
  const scope=query.group?"&group="+data.groups[0].id:"";
  if(section==="assignments") return <>
    {context}
    {query.assess==="1"?<TeacherAssessments query={query}/>:<Link prefetch={false} className={action} href={"/teacher/assignments?assess=1"+scope}>بنك الأسئلة وإعداد الاختبارات وتصحيحها</Link>}
    {query.result==="saved"&&<p role="status">تم نشر الواجب.</p>}
    {query.result==="reviewed"&&<p role="status">تم حفظ تعليق التصحيح.</p>}
    {query.result==="invalid"&&<p role="alert">تعذر الحفظ. راجع التكليف والموعد والحقول.</p>}
    {!!data.groups.length&&<form action={publishHomework} className={card}>
      {query.group&&<input type="hidden" name="contextGroup" value={query.group}/>}
      <h2 className="font-bold">واجب جديد</h2>
      <div className={grid}>
        <label>المجموعة<select name="group" className="field" required>{data.groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label>العنوان<input className="field" name="title" required minLength={3} maxLength={120}/></label>
        <label>موعد التسليم<input type="date" className="field" min={today()} name="due" required/></label>
        <label><input type="checkbox" name="allow_late"/> السماح بالتسليم بعد الموعد مع تسجيل وقت التسليم الفعلي</label>
      </div>
      <label className="block">التعليمات<textarea className="field" name="instructions" required maxLength={5000}/></label>
      <button className="min-h-11 rounded-lg bg-primary px-5 text-white">نشر للمجموعة</button>
    </form>}
    <h2 className="font-bold">الواجبات</h2>{!data.tasks.length&&empty}
    {data.tasks.map(t=><article className={card} key={t.id}>
      <h3>{t.title} · {t.service} · {t.due_on}</h3>
      <Link className={action} href={"/teacher/assignments?task="+t.id+scope}>مراجعة التسليمات</Link>
      {query.task===t.id&&<Reviews task={t.id} group={query.group}/>}
    </article>)}
    <h2 className="font-bold">الاختبارات المفتوحة والقادمة</h2>{!data.exams.length&&empty}
    {data.exams.map(t=><article className={card} key={t.id}>{t.title} · {t.service} · {timestamp(t.opens_at)} — {timestamp(t.closes_at)}</article>)}
  </>;
  const attendance=section==="attendance";
  const now=new Date().getTime();
  const rows=data.sessions.filter(s=>(!attendance||s.status==="completed")&&(!query.day||localDate(s.starts_at)===query.day));
  const selected=attendance&&rows.find(r=>r.id===query.session);
  const history=selected?await (await sessionClient())?.rpc("teacher_attendance_history",{p_session:selected.id}):null;
  return <>
    {context}
    <form className="flex flex-wrap items-end gap-3">
      {query.group&&<input type="hidden" name="group" value={query.group}/>}
      <label>تاريخ الحصة<input type="date" className="field" name="day" defaultValue={query.day}/></label>
      <button className={action}>تصفية</button><Link className={action} href={(attendance?"/teacher/attendance":"/teacher/sessions")+scope.replace("&","?")}>كل التواريخ</Link></form>
    <p>يعرض السجل آخر ٩٣ يومًا والحصص القادمة بتوقيت القاهرة.</p>
    {selected&&<TeacherReview session={selected.id} result={query.result} group={query.group} day={query.day}/>}
    {!attendance&&(query.group?<Link className={action} href="/teacher/sessions">متابعة طلبات الجدول لكل المجموعات</Link>:<SessionRequests message={query.result}/>)}
    {selected&&<section className={card}><h2 className="font-bold">سجل التعديلات · {selected.title}</h2>
      {!Array.isArray(history?.data)?unavailable:!history.data.length?empty:history.data.map((event:{student_name:string;new_status:string;marked_at:string},i:number)=>
        <p key={i}>{event.student_name} · {({present:"حاضر",absent:"غائب",late:"متأخر"} as Record<string,string>)[event.new_status]??"غير مسجل"} · {timestamp(event.marked_at)}</p>)}</section>}
    <div className={grid}>{!rows.length&&empty}{rows.map(s=><article key={s.id} className={card}>
      <h2 className="font-bold">{s.title} · {s.service}</h2><p>{timestamp(s.starts_at)} — {timestamp(s.ends_at)}</p>
      <p>{sessionPhase(s,now)} {s.substitute&&"· أنت بديل لهذه الحصة فقط"}</p>
      {s.pending&&<p>{s.pending==="change"?"تعديل الموعد قيد المراجعة":s.pending==="cancel"?"طلب الإلغاء قيد المراجعة":"الاعتذار واختيار البديل قيد المراجعة"}</p>}
      {s.status==="scheduled"&&!s.pending&&!s.substitute&&Date.parse(s.ends_at)>now&&<SessionChange id={s.id}/>}
      {s.status==="scheduled"&&!s.pending&&Date.parse(s.ends_at)<=now&&<FinishSession id={s.id}/>}
      {s.status==="scheduled"&&Date.parse(s.starts_at)-now<=900000&&Date.parse(s.ends_at)>now&&<TeacherJoin session={s.id}/>}
      {s.status==="completed"&&<Link className={action} href={"/teacher/attendance?session="+s.id+scope+(query.day?"&day="+encodeURIComponent(query.day):"")}>سجل الحضور</Link>}
    </article>)}</div>
  </>;
}

export async function TeacherWorkspace({section,query}:{section:Section;query:Query}) {
  const account=await getAccount();
  if(!account?.roles.includes("teacher")) redirect("/account");
  const client=await sessionClient();
  const messaging=section==="chat"||section==="help";
  const [result,ledger]=await Promise.all([
    !messaging&&section!=="finance"?client?.rpc("teacher_workspace"):null,
    section==="finance"||section==="overview"?client?.rpc("teacher_earning_entries"):null
  ]);
  const entries:Earning[]|null=Array.isArray(ledger?.data)?ledger.data:null;
  const data:TeacherData|null=result?.data?.summary?result.data:null;
  const {ticket,thread}=conversationSelection(query);
  return <main id="main-content" tabIndex={-1} dir="rtl" className="dashboard-width space-y-5 py-6">
    <h1 className="text-2xl font-bold">{section==="overview"?"لوحة المدرس":teacherNavigation.find(item=>item.id===section)?.label}</h1>
    {messaging?<MessageWorkspace key={ticket??thread??section} roles={account.roles} supportOnly={section==="help"} ticketId={ticket} threadId={thread}/>:
    section==="finance"?(!entries?unavailable:<>
      <TeacherAgreements result={query.result}/>
      <TransferStatement />
      <p>كشف القيود المسجلة، بما فيها القيود التاريخية. المعتمد غير المصروف {money(outstanding(entries))}</p>
      {!entries.length&&empty}
      {entries.length>0&&<ReportExport title="كشف المستحقات"/>}
      {entries.map(e=><article key={e.id} className={card}>
        <h2 className="font-bold">{e.course} · {e.session??"قيد تاريخي"}</h2>
        <p>{money(BigInt(e.amount))} · {e.paid?"مصروف":e.reserved?"محجوز":e.approved?"معتمد":"قيد المراجعة"}</p>
        <OperationForm kind="inquiry" resource={e.id}/>
      </article>)}
      <OperationHistory view="teacher" kind="inquiry"/>
      <Link className={action} href="/teacher/help">استفسار مالي</Link></>):
    !data?unavailable:section==="overview"?<Overview data={data} entries={entries}/>:<Academic data={data} section={section} query={query}/>}
  </main>;
}
