import { FilterForm } from "@/shared/components/ui/responsive-filters";
import { ScrollableTabs, SectionTabs } from "@/shared/components/ui/scrollable-tabs";
import {HomeworkReview} from "@/features/assignments/homework-review";
import {ReviewQueue} from "@/features/exams/review-queue";
import {Revisions} from "@/features/assignments/revisions";
import { action, card, grid, Heading, Empty, empty, Status, Indicator, Page } from "../presentation";
import { Records } from "@/shared/components/ui/records";
import { GraduationCap, Wallet, NotebookPen, ArrowLeft, ClipboardList, LibraryBig, ChartNoAxesCombined } from "lucide-react";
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
const paymentLabel=(e:Earning)=>e.paid?"مصروف":e.reserved?"محجوز":e.approved?"معتمد":"قيد المراجعة";
function Balances({entries}:{entries:Earning[]}) {
  const totals=earningTotals(entries);
  return <dl className="ts-summary">
    {([["قيد المراجعة",totals.pending],["متاح للتسوية",totals.available],["محجوز للصرف",totals.reserved],["مصروف فعليًا",totals.paid]] as const)
      .map(([title,value])=><div key={title}><dt>{title}</dt><dd>{money(value)}</dd></div>)}
  </dl>;
}
const unavailable=<p role="alert" className={card}>تعذر تحميل البيانات. أعد المحاولة أو تواصل مع الدعم.</p>;
const states:Record<string,string>={published:"منشور",draft:"مسودة",pending:"قيد المراجعة",active:"نشط",scheduled:"مجدولة",completed:"مكتملة",cancelled:"ملغاة",archived:"مؤرشف",rejected:"مرفوض"};

const today=()=>localDate(new Date());

function Overview({data,entries}:{data:TeacherData;entries:Earning[]|null}) {
  const {summary:m}=data;
  const now=new Date();
  const {next,today:lessons}=dailySchedule(data.sessions,now);

  const metrics=[
    ["طلاب نشطون",m.students,"progress",Users],["مقررات من تأليفي",data.courses.length,"courses",LibraryBig],
    ["مجموعات نشطة",m.groups,"groups",Users],["تقوية نشطة",data.classes.filter(c=>c.status==="active").length,"remedial-classes",BookOpen],
    ["حصص اليوم",lessons.length,"sessions",CalendarDays],["الحضور المسجل",attendanceRate(m),"attendance",CircleCheck],
    ["بانتظار التصحيح",m.grading,"assignments",Clock],["اختبارات قادمة",m.exams,"assignments#exams",CalendarDays],
  ] as const;
  return <>
    <section className="ts-hero">
      <div className="space-y-3">
      <h2 className="flex items-center gap-2 font-bold"><CalendarDays aria-hidden size={20}/>الحصة الأقرب</h2>
      {next?<><h3 className="text-xl font-bold">{next.title} · {next.service}</h3>
        <p>{timestamp(next.starts_at)} — {timestamp(next.ends_at)}</p>
        {Date.parse(next.starts_at)-now.getTime()<=900000?<TeacherJoin session={next.id}/>:<p>يفتح الانضمام قبل البداية بربع ساعة.</p>}</>:<p>لا توجد حصص قادمة في جدولك.</p>}
      <Link className={action} href="/teacher/sessions">عرض الجدول <ArrowLeft size={16}/></Link>
      </div>
      <div className="hidden rounded-2xl border border-white/30 bg-white/10 px-7 py-4 text-center sm:block">
        <p>{now.toLocaleDateString("ar-EG",{weekday:"long",timeZone:"Africa/Cairo"})}</p>
        <strong className="block text-4xl">{now.toLocaleDateString("ar-EG",{day:"numeric",timeZone:"Africa/Cairo"})}</strong>
        {now.toLocaleDateString("ar-EG",{month:"long",timeZone:"Africa/Cairo"})}
      </div>
    </section>
    <div className="ts-actions">
      <Link className={action} href="/teacher/assignments"><NotebookPen size={18}/>إعداد واجب أو اختبار</Link>
      <Link className={action} href="/teacher/attendance"><ClipboardList size={18}/>مراجعة الحضور</Link>
      <Link className={action} href="/teacher/progress"><ChartNoAxesCombined size={18}/>تقدم الطلاب</Link>
    </div>
    <div className="ts-stats">{metrics.map(([label,value,path,Icon])=>
      <Indicator key={label} label={label} icon={Icon} href={path?"/teacher/"+path:undefined} value={value}/>)}</div>
    <div className={lessons.length?grid:"ts-list"}>
      {!!lessons.length&&<section className={card}>
        <Heading icon={CalendarDays}>تفاصيل اليوم</Heading>
        {lessons.map(s=><p key={s.id} className="border-t py-2">{s.title} · {s.service} · {timestamp(s.starts_at)} <Status>{sessionPhase(s,now.getTime())}</Status></p>)}
      </section>}
      <section className={card}>
        <Heading icon={Wallet}>المستحقات المالية</Heading>
        {entries?<Balances entries={entries}/>:unavailable}
        <Link href="/teacher/finance" className={action}>كشف المستحقات</Link>
      </section>
    </div>
  </>;
}

async function Report({data,query}:{data:TeacherData;query:Query}) {
  const group=data.groups.find(g=>g.id===query.group);
  const room=data.classes.find(r=>r.id===query.room);
  if(!query.group&&!query.room) return <><Heading icon={ChartNoAxesCombined}>اختر المجموعة أو الفصل لعرض تقرير الطلاب</Heading><div className={grid}>
    {[...data.groups,...data.classes].map(s=><Link key={s.id} className={card} href={"/teacher/progress?"+("starts_on" in s?"room":"group")+"="+s.id}>{s.name}</Link>)}
    {!data.groups.length&&!data.classes.length&&<Empty>تظهر التقارير عند إسناد مجموعة أو فصل لك.</Empty>}</div></>;
  if(!group===!room || (query.group&&query.room)) return <p role="alert">هذا التقرير غير متاح لحسابك.</p>;
  const period=reportPeriod(query.from,query.to);
  const filter=<FilterForm keys={["from","to"]} className="ts-filters print:hidden">
    <input type="hidden" name={group?"group":"room"} value={group?.id??room?.id}/>
    <label>من تاريخ<input className="field" type="date" name="from" max={today()} defaultValue={period?.start??query.from} required/></label>
    <label>إلى تاريخ<input className="field" type="date" name="to" max={today()} defaultValue={period?.end??query.to} required/></label>
    <button className={action}>عرض التقرير</button>
    <Link className={action} href={"/teacher/progress?"+(group?"group="+group.id:"room="+room?.id)}>آخر ٣٠ يومًا</Link>
  </FilterForm>;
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
    {!!res.data.length&&<Records alwaysSearch label="بحث باسم الطالب" labels={res.data.map((r:{name:string})=>r.name)}>{res.data.map((row:LearningRecord&{name:string;id:string})=>
      <article className={card} key={row.id}><h3 className="font-bold">{row.name}</h3>
        <p>الحضور {attendanceRate(row)} · التأخير {row.late} · الغياب {row.absent} · بعذر {row.excused??0}</p>
        {row.eligible>row.late+row.present+row.absent+(row.excused??0)&&<p>نسبة مؤقتة لحين اكتمال مراجعة الحضور.</p>}
        {followupReasons(row,rules?.data??{}).map((reason,index)=><p key={index} className="font-semibold">متابعة مقترحة · {reason}</p>)}
        {group&&<p>واجبات مسلّمة {row.submitted} من {row.due}</p>}
        {row.grades?.map((g,i)=><p key={i}>{g.title} · {g.score} من {g.maximum}</p>)}
        <OperationForm resource={service} student={row.id}/>
      </article>)}</Records>}
    <OperationHistory view="teacher" resource={service}/></>;
}

async function Reviews({task,group}:{task:string;group?:string}) {
  const rows=await (await sessionClient())?.rpc("teacher_homework_responses",{p_task:task});
  if(!rows||rows.error) return unavailable;
  if(!rows.data?.length) return <p>لا توجد تسليمات متاحة للمراجعة.</p>;
  return rows.data.map((row:{student:string;name:string;response:string;feedback:string|null;submitted:string})=>
    <section key={row.student+row.submitted}><form action={reviewHomework} className="grid gap-3 border-t pt-3">
      <input type="hidden" name="task" value={task}/>
      {group&&<input type="hidden" name="contextGroup" value={group}/>}
      <input type="hidden" name="student" value={row.student}/>
      <h3 className="font-semibold">{row.name}</h3>
      <p className="whitespace-pre-wrap">{row.response}</p>
      <label>تعليق التصحيح<textarea required className="field" name="feedback" maxLength={5000} defaultValue={row.feedback??""}/></label>
      <button className={action}>حفظ التعليق للطالب</button>
    </form><Revisions task={task} student={row.student} submitted={row.submitted}/></section>);
}

async function Academic({section,data:workspace,query}:{section:Section;data:TeacherData;query:Query}) {
  let data=workspace;
  if(section==="progress") return <Report data={data} query={query}/>;
  if(section==="courses") return <><EditionWorkspace/>
    {!!data.courses.length&&<details><summary className={action}>فهرس المقررات وحالة النشر</summary>
      {data.courses.map(c=><p key={c.id}>{c.title} · {states[c.status]??"غير مصنف"}</p>)}</details>}</>;
  if(section==="groups") return !data.groups.length?<Empty>لا توجد مجموعات مسندة إليك حاليًا.</Empty>:
    <Records alwaysSearch label="بحث بالمجموعة أو المقرر" labels={data.groups.map(g=>g.name+" "+(g.course_title??""))}>
    {data.groups.map(group=><article key={group.id} className={card}>
      <Heading icon={Users}>{group.name}</Heading>
      {group.course_title&&<p>{group.course_title}</p>}
      {group.member_count!=null&&<>
        <p>{groupSchedule(group)}</p>
        {!!group.capacity&&<progress className="w-full accent-emerald-700" aria-label="سعة المجموعة" value={group.member_count} max={group.capacity}/>}
        <p>عدد الطلاب {group.member_count} من {group.capacity}</p>
        <div className="flex flex-wrap gap-2">
          <Link className={action} href={"/teacher/sessions?group="+group.id}>حصص المجموعة</Link>
          <Link className={action} href={"/teacher/attendance?group="+group.id}>سجل الحضور</Link>
          <Link className={action} href={"/teacher/assignments?group="+group.id}>الواجبات والاختبارات</Link>
        </div>
      </>}
      <Link className={action} href={"/teacher/progress?group="+group.id}>تقدم الطلاب</Link>
    </article>)}</Records>;
  if(section==="remedial") return <><Heading icon={GraduationCap}>المقترحات والتقييمات</Heading><TeacherProposal result={query.result}/><Evaluations view="teacher"/>
    {!data.classes.length&&empty}<Records label="بحث في فصول التقوية" labels={data.classes.map(r=>r.name)} categories={data.classes.map(r=>states[r.status]??"غير مصنف")}>{data.classes.map(r=><article key={r.id} className={card}>
      <h2 className="font-bold">{r.name}</h2><p><Status state={r.status}>{states[r.status]??"غير مصنف"}</Status> · {r.starts_on} — {r.ends_on}</p>
      <Link className={action} href={"/teacher/progress?room="+r.id}>تقدم الطلاب</Link>
    </article>)}</Records></>;
  const allGroups=data.groups;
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
    <SectionTabs label="أقسام التكليفات" className={action} links={[
      { href: "#homework", label: "الواجبات" }, { href: "#exams", label: "الاختبارات" },
    ]} />
    <ReviewQueue role="teacher"/>
    {query.assess==="1"?<TeacherAssessments query={query}/>:<Link prefetch={false} className={action} href={"/teacher/assignments?assess=1"+scope}>بنك الأسئلة وإعداد الاختبارات وتصحيحها</Link>}
    {query.result==="saved"&&<p role="status">تم نشر الواجب.</p>}
    {query.result==="reviewed"&&<p role="status">تم حفظ تعليق التصحيح.</p>}
    {query.result==="invalid"&&<p role="alert">تعذر الحفظ. راجع التكليف والموعد والحقول.</p>}
    <HomeworkReview/>
    <section id="homework" className="ts-list">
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
    <Records layout="list" key={query.task} initialIndex={data.tasks.findIndex(t=>t.id===query.task)} label="بحث في الواجبات" labels={data.tasks.map(t=>t.title+" "+t.service)}>
    {data.tasks.map(t=><article className={card} key={t.id}>
      <h3>{t.title} · {t.service} · {t.due_on}</h3>
      <Link className={action} href={"/teacher/assignments?task="+t.id+scope}>مراجعة التسليمات</Link>
      {query.task===t.id&&<Reviews task={t.id} group={query.group}/>}
    </article>)}
    </Records>
    </section>
    <h2 id="exams" className="font-bold">الاختبارات المفتوحة والقادمة</h2>{!data.exams.length&&empty}
    <Records label="بحث في الاختبارات" labels={data.exams.map(t=>t.title+" "+t.service)}>
      {data.exams.map(t=><article className={card} key={t.id}>{t.title} · {t.service} · {timestamp(t.opens_at)} — {timestamp(t.closes_at)}</article>)}
    </Records>
  </>;
  const attendance=section==="attendance";
  const now=new Date().getTime();
  const rows=data.sessions.filter(s=>(!attendance||s.status==="completed")&&(!query.day||localDate(s.starts_at)===query.day));
  const selected=attendance&&rows.find(r=>r.id===query.session);
  const history=selected?await (await sessionClient())?.rpc("teacher_attendance_history",{p_session:selected.id}):null;
  return <>
    {context}
    <FilterForm keys={["group","day"]} className="ts-filters">
      {!!allGroups.length&&<label>المجموعة<select name="group" className="field" defaultValue={query.group??""}>
        <option value="">كل المجموعات</option>{allGroups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
      <label>تاريخ الحصة<input type="date" className="field" name="day" defaultValue={query.day}/></label>
      <button className={action}>تصفية</button><Link className={action} href={(attendance?"/teacher/attendance":"/teacher/sessions")+scope.replace("&","?")}>كل التواريخ</Link></FilterForm>
    {!attendance&&<ScrollableTabs aria-label="أيام الحصص" className="gap-2">{Array.from({length:7},(_,i)=>{
      const day=new Date(today()+"T12:00:00Z");
      day.setUTCDate(day.getUTCDate()+i);
      const date=localDate(day);
      return <Link key={date} href={"/teacher/sessions?day="+date+scope} aria-current={query.day===date?"date":undefined}
        className="min-w-20 rounded-xl border bg-white p-2 text-center text-sm hover:bg-emerald-50 aria-current:border-primary aria-current:bg-emerald-100">
        {i?day.toLocaleDateString("ar-EG",{weekday:"short",timeZone:"Africa/Cairo"}):"اليوم"}
        <strong className="block text-lg">{day.getUTCDate()}</strong>
        {data.sessions.filter(s=>localDate(s.starts_at)===date&&s.status!=="cancelled").length} حصص
      </Link>;
    })}</ScrollableTabs>}
    <p className="text-sm text-muted-foreground">يعرض السجل آخر ٩٣ يومًا والحصص القادمة بتوقيت القاهرة.</p>
    {selected&&<TeacherReview session={selected.id} result={query.result} group={query.group} day={query.day}/>}
    {!attendance&&(query.group?<Link className={action} href="/teacher/sessions">متابعة طلبات الجدول لكل المجموعات</Link>:<SessionRequests message={query.result}/>)}
    {selected&&<section className={card}><h2 className="font-bold">سجل التعديلات · {selected.title}</h2>
      {!Array.isArray(history?.data)?unavailable:!history.data.length?empty:history.data.map((event:{student_name:string;new_status:string;marked_at:string},i:number)=>
        <p key={i}>{event.student_name} · {({present:"حاضر",absent:"غائب",late:"متأخر"} as Record<string,string>)[event.new_status]??"غير مسجل"} · {timestamp(event.marked_at)}</p>)}</section>}
    {!rows.length&&<Empty>{attendance?"لا توجد حصص مكتملة لمراجعة حضورها في هذا النطاق.":"لا توجد حصص ضمن الاختيار الحالي."}</Empty>}
    <Records label="بحث باسم الحصة أو المجموعة" labels={rows.map(s=>s.title+" "+s.service)} categories={rows.map(s=>sessionPhase(s,now))}>
    {rows.map(s=><article key={s.id} className={card}>
      <h2 className="font-bold">{s.title} · {s.service}</h2><p>{timestamp(s.starts_at)} — {timestamp(s.ends_at)}</p>
      <p><Status state={s.status}>{sessionPhase(s,now)}</Status> {s.substitute&&"· أنت بديل لهذه الحصة فقط"}</p>
      {s.pending&&<p>{s.pending==="change"?"تعديل الموعد قيد المراجعة":s.pending==="cancel"?"طلب الإلغاء قيد المراجعة":"الاعتذار واختيار البديل قيد المراجعة"}</p>}
      {s.status==="scheduled"&&!s.pending&&!s.substitute&&Date.parse(s.ends_at)>now&&<SessionChange id={s.id}/>}
      {s.status==="scheduled"&&!s.pending&&Date.parse(s.ends_at)<=now&&<FinishSession id={s.id}/>}
      {s.status==="scheduled"&&Date.parse(s.starts_at)-now<=900000&&Date.parse(s.ends_at)>now&&<TeacherJoin session={s.id}/>}
      {s.status==="completed"&&<Link className={action} href={"/teacher/attendance?session="+s.id+scope+(query.day?"&day="+encodeURIComponent(query.day):"")}>سجل الحضور</Link>}
    </article>)}</Records>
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
  return <Page area={section} title={section==="overview"?"لوحة المدرس":teacherNavigation.find(item=>item.id===section)?.label}>
    {messaging?<MessageWorkspace key={ticket??thread??section} roles={account.roles} supportPortal={section==="help"?"teacher":undefined} ticketId={ticket} threadId={thread}/>:
    section==="finance"?(!entries?unavailable:<>
      <section className={card}><Heading icon={Wallet}>ملخص المستحقات</Heading><Balances entries={entries}/></section>
      <TeacherAgreements result={query.result}/>
      <TransferStatement />
      <Heading icon={ClipboardList}>كشف القيود</Heading>
      {!!entries.length&&<p>المعتمد غير المصروف {money(outstanding(entries))}</p>}
      {!entries.length&&empty}
      {entries.length>0&&<ReportExport title="كشف المستحقات"/>}
      <Records layout="list" label="بحث في القيود" labels={entries.map(e=>e.course+" "+(e.session??""))} categories={entries.map(paymentLabel)}>
      {entries.map(e=><article key={e.id} className={card}>
        <h2 className="font-bold">{e.course} · {e.session??"قيد تاريخي"}</h2>
        <p><strong>{money(BigInt(e.amount))}</strong> <Status state={e.paid?"completed":e.approved?"approved":"pending"}>{paymentLabel(e)}</Status></p>
        <OperationForm kind="inquiry" resource={e.id}/>
      </article>)}
      </Records>
      <OperationHistory view="teacher" kind="inquiry"/>
      <Link className={action} href="/teacher/help">استفسار مالي</Link></>):
    !data?unavailable:section==="overview"?<Overview data={data} entries={entries}/>:<Academic data={data} section={section} query={query}/>}
  </Page>;
}
