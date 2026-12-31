import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import {TransferTerms} from "@/features/enrollments/transfer-terms";
import {StudentConflict} from "@/features/sessions/student-conflict";
import {AcademicRequest} from "@/features/teachers/academic-request";
import {OperationHistory} from "@/features/teachers/operation-history";
import {Recordings} from "@/features/integrations/meetings/recordings";
import {RoleWeekCalendar,type WeekLesson} from "@/dashboards/shared/role-week-calendar";
import {cairoSessionInput} from "@/features/sessions/session-time";
import Link from "next/link";
import {studentContext,studentCourses,studentGroups,studentSchedule} from "@/features/enrollments/student-study";
import {progressPercentage} from "@/features/catalog/lesson-progress";
import {studentJoinUrl} from "@/features/integrations/meetings/student-join-url";
import {StudyPage,StudyList,cairo,action} from "../study-list";

export function Courses({rows}:{rows:Awaited<ReturnType<typeof studentCourses>>}) {
  return <StudyList items={rows} empty="لا توجد مقررات نشطة حاليًا.">
    {course=>{
      const percent=progressPercentage(course.completed_lessons,course.total_lessons);
      return <article key={course.course_id} className="soft-card space-y-3 p-5">
        <h3 className="text-lg font-bold">{course.course_title}</h3>
        {percent===null ? <p>لا توجد دروس متاحة</p> : <>
          <p>أنجزت {course.completed_lessons} من {course.total_lessons} درسًا · {percent}٪</p>
          <progress className="block w-full accent-emerald-700" aria-label="تقدم الدراسة" value={percent} max="100"/>
          <Link className={action} href={"/courses/"+course.course_id+"/lessons"}>{course.completed_lessons?"متابعة الدراسة":"بدء الدراسة"}</Link>
        </>}
      </article>;
    }}
  </StudyList>;
}
export async function MyCourses({searchParams}:{searchParams:Promise<{view?:string}>}) {
  const history=(await searchParams).view==="previous";
  const context=await studentContext();
  const result=history?await context.db?.rpc("finance_catalog"):null;
  type Past={kind:string;title:string;state:string;ends_at:string};
  const previous:Past[]|null=!result?.error&&Array.isArray(result?.data?.subscriptions)?
    result.data.subscriptions.filter((row:Past)=>["course","group"].includes(row.kind)&&row.state==="expired"):null;
  return <StudyPage title="مقرراتي" href="/student/subscriptions" label="الحجز والاشتراكات">
    <ScrollableTabs aria-label="فترة الدراسة" className="flex gap-4">
      <Link href="/student/courses" className={action} aria-current={!history?"page":undefined}>الحالية</Link>
      <Link href="/student/courses?view=previous" className={action} aria-current={history?"page":undefined}>السابقة</Link>
    </ScrollableTabs>
    {history?<StudyList items={previous} empty="لا توجد اشتراكات دراسية منتهية.">
      {row=><article key={JSON.stringify(row)} className="soft-card space-y-2 p-4">
        <h3 className="font-bold">{row.title}</h3>
        <p>انتهى الاشتراك في {new Date(row.ends_at).toLocaleDateString("ar-EG",{timeZone:"Africa/Cairo"})}</p>
        <Link className="underline" href="/student/subscriptions">مراجعة خيارات الاشتراك</Link>
      </article>}
    </StudyList>:<Courses rows={await studentCourses(context)}/>}
  </StudyPage>;
}
export async function MyGroups({searchParams}:{searchParams:Promise<{view?:string}>}) {
  const table=(await searchParams).view==="table";
  const context=await studentContext();
  const rows=await studentGroups(context);
  const [result,sources]=await Promise.all([context.db?.rpc("student_group_choices"),context.db?.rpc("transfer_review_sources",{p_student:context.id})]);
  const options:{item:string;target:string;description:string}[]=Array.isArray(result?.data)?result.data:[];
  return <StudyPage title="مجموعاتي" href="/student/schedule" label="عرض الجدول">
    <OperationHistory view="self" kind="transfer"/>
    <TransferTerms student={context.id} sources={Array.isArray(sources?.data)?sources.data:[]}/>
    {options.length>0&&<section className="soft-card space-y-3 p-4">
      <h2 className="font-bold">بدائل النقل دون رسوم · أقرب حصة بتوقيت القاهرة</h2>
      {options.map(o=><article key={o.item+o.target}><p>{o.description}</p>
       <AcademicRequest mode="transfer" id={o.item} target={o.target}/></article>)}
    </section>}
    <Link className="inline-flex min-h-11 items-center text-primary underline" href={table?"/student/groups":"/student/groups?view=table"}>
      {table?"عرض البطاقات":"عرض الجدول"}
    </Link>
    {table&&rows?.length?<div className="soft-card overflow-auto" role="region" aria-label="جدول مجموعاتي" tabIndex={0}>
      <table className="w-full text-start">
        <thead><tr>{["المجموعة","المقرر","تاريخ الانضمام","الحصص"].map(h=><th scope="col" key={h} className="p-3 text-start">{h}</th>)}</tr></thead>
        <tbody>{rows.map(g=><tr key={g.group_id} className="border-t">
          <th scope="row" className="p-3 text-start">{g.group_name}</th>
          <td className="p-3">{g.course_title}</td>
          <td className="p-3">{cairo.format(new Date(g.enrolled_at))}</td>
          <td className="p-3"><Link href={"/student/schedule?group="+g.group_id} className={action}>حصص {g.group_name}</Link></td>
        </tr>)}</tbody>
      </table>
    </div>:<StudyList items={rows} empty="لم تنضم إلى مجموعة نشطة بعد.">
      {g=><article key={g.group_id} className="soft-card space-y-3 p-5">
        <h2 className="font-bold">{g.group_name}</h2>
        <p>{g.course_title}</p>
        <p>انضممت في {cairo.format(new Date(g.enrolled_at))}</p>
        <Link className={action} href={"/student/schedule?group="+g.group_id}>حصص المجموعة</Link>
      </article>}
    </StudyList>}
  </StudyPage>;
}
export function Sessions({rows,now}:{rows:Awaited<ReturnType<typeof studentSchedule>>;now:number}) {
  return <StudyList items={rows} empty="لا توجد حصص في الفترة المحددة.">
    {s=>{
      const start=Date.parse(s.starts_at),end=Date.parse(s.ends_at);
      const live=s.status==="scheduled" && start<=now && now<end;
      return <article key={s.id} className="soft-card space-y-3 p-5">
        <h3 className="font-bold">{s.title}</h3>
        <p>{s.teacherName}</p>
        <p>{s.remedial_class_id?"تقوية":"مجموعة"} · {s.status==="cancelled"?"ملغاة":s.status==="completed"?"مكتملة":live?"في موعد الحصة":now>=end?"بانتظار التحديث":"مجدولة"}</p>
        <time dateTime={s.starts_at}>{cairo.format(start)} بتوقيت القاهرة</time>
        {live&&<Link prefetch={false} className={action} href={"/student/schedule?join="+s.id}>التحقق من إمكانية الدخول</Link>}
      </article>;
    }}
  </StudyList>;
}
export async function Schedule({searchParams}:{searchParams:Promise<{group?:string;join?:string;period?:string}>}) {
  const {group,join,period}=await searchParams;
  const now=new Date(),past=period==="past";
  const context=await studentContext();
  const data=await studentSchedule(context,now,past);
  const rows=group ? data?.filter(row=>row.group_id===group)??null : data;
  const lessons:WeekLesson[]=(rows??[]).map(s=>{
    const local=cairoSessionInput(new Date(s.starts_at));
    return {id:s.id,title:s.title,courseId:s.group_id??s.remedial_class_id,teacherName:s.teacherName??"اسم المدرس غير متاح",groupName:s.groupName,
      date:local.slice(0,10),time:local.slice(11,16),duration:Math.max(1,Math.round((Date.parse(s.ends_at)-Date.parse(s.starts_at))/60000)),
      source:"session-preview",status:s.status,joinPath:!past&&s.status==="scheduled"?"/student/schedule?join="+s.id:undefined};
  });
  const conflicts=past?[]:(data??[]).flatMap((first,i,all)=>first.status!=="scheduled"?[]:
    all.slice(i+1).filter(second=>second.status==="scheduled"&&first.id!==second.id&&
      (!group||first.group_id===group||second.group_id===group)&&
      Date.parse(first.starts_at)<Date.parse(second.ends_at)&&Date.parse(second.starts_at)<Date.parse(first.ends_at))
      .map(second=>({first,second})));
  const meeting=join && rows?.some(row=>row.id===join)?await studentJoinUrl(join):null;
  return <StudyPage title="الجدول والحصص" href={past||group?"/student/schedule":"/student/schedule?period=past"} label={past||group?"كل الحصص القادمة":"الحصص السابقة"}>
    {conflicts.map(({first,second})=><section key={first.id+second.id} className="soft-card p-4">
      <h2 className="font-bold">تعارض في الجدول</h2>
      <p>{first.title} · {cairo.format(new Date(first.starts_at))}</p>
      <p>{second.title} · {cairo.format(new Date(second.starts_at))}</p>
      <StudentConflict first={first.id} second={second.id}/>
    </section>)}
    {join && (meeting?<a href={meeting} target="_blank" rel="noopener noreferrer" className={action}>دخول الحصة</a>:<p role="alert">الدخول غير متاح حاليًا. راجع موعد الحصة أو تواصل مع الدعم.</p>)}
    {rows ? <RoleWeekCalendar lessons={lessons} role="student" preFiltered studentId={context.id} teacherId="" today={cairoSessionInput(now).slice(0,10)}/> : <p role="alert">تعذّر تحميل الجدول.</p>}
    {!group&&<Recordings/>}
  </StudyPage>;
}
