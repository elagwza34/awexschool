import {AcademicRequest} from "@/features/teachers/academic-request";
import {OperationHistory} from "@/features/teachers/operation-history";
import {cairoSessionInput} from "@/features/sessions/session-time";
import Link from "next/link";
import {studentContext} from "@/features/enrollments/student-study";
import {OperationForm} from "@/features/teachers/operation-form";
import {isUuid} from "@/features/attendance/attendance-data";
import {StudyList,StudyPage,cairo} from "../study-list";
import {attendanceSummary} from "@/features/attendance/student-summary";

const labels: Record<string,string>={present:"حاضر",late:"متأخر",absent:"غائب",excused:"غياب بعذر معتمد"};
type RecordRow={session_id:string;status:string;class_sessions:{title:string;starts_at:string;status:string}|null};

export default async function StudentAttendance({searchParams}:{searchParams:Promise<{session?:string;from?:string;until?:string}>}) {
  const {db,id}=await studentContext();
  const {session,from="",until=""}=await searchParams;
  const dateOk=(value:string)=>typeof value==="string"&&(!value||(/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().startsWith(value)));
  const valid=(session===undefined || (typeof session==="string" && isUuid(session)))&&dateOk(from)&&dateOk(until)&&(!from||!until||from<=until);
  const result=valid ? await db?.from("session_attendance")
    .select("session_id,status,class_sessions(title,starts_at,status)")
    .eq("student_id",id).order("marked_at",{ascending:false}).limit(100) : null;
  const records=result?.error?null:result?.data as unknown as RecordRow[]|undefined;
  const rows=records?.filter(row=>{
    if(session&&session!==row.session_id)return false;
    if(!from&&!until)return true;
    if(!row.class_sessions)return false;
    const day=cairoSessionInput(new Date(row.class_sessions.starts_at)).slice(0,10);
    return (!from||day>=from)&&(!until||day<=until);
  });
  const eligible=rows?.filter(row=>row.class_sessions?.status==="completed");
  const summary=attendanceSummary(eligible??[]);
  return <StudyPage title="الحضور والغياب">
    <form className="soft-card grid gap-3 p-4 sm:grid-cols-3">
      <label>من تاريخ<input className="field" type="date" name="from" defaultValue={valid?from:""}/></label>
      <label>حتى تاريخ<input className="field" type="date" name="until" defaultValue={valid?until:""}/></label>
      <button className="min-h-11 underline">تصفية آخر ١٠٠ سجل</button>
    </form>
    {!valid&&<p role="alert">راجع التاريخ أو رابط الحصة.</p>}
    <OperationHistory view="self" kind="attendance_review"/>
    {rows && <div className="soft-card space-y-2 p-5">
      <h2 className="font-bold">نسبة الحضور المؤقتة للحصص المكتملة في آخر ١٠٠ سجل</h2>
      <strong className="text-2xl">{summary.percent}</strong>
      <p>حاضر {summary.present} · متأخر {summary.late} · غائب {summary.absent} · بعذر {summary.excused}</p>
      <p>المتأخر محسوب ضمن الحضور. الأعذار المعتمدة والحالات غير المحسومة مستبعدة.</p>
    </div>}
    {session&&<Link className="inline-flex min-h-11 items-center underline" href="/student/attendance">كل السجلات</Link>}
    <StudyList items={rows??null} empty="لا توجد سجلات متاحة.">
      {r=><article key={r.session_id} className="soft-card space-y-3 p-5">
        <h2 className="font-bold">{r.class_sessions?.title??"حصة دراسية"}</h2>
        {r.class_sessions&&<p>{cairo.format(new Date(r.class_sessions.starts_at))}</p>}
        <p>{r.class_sessions?.status==="completed" ? labels[r.status]??"قيد المراجعة" : "خارج النسبة"}</p>
        {r.class_sessions?.status==="completed"&&["present","absent","late"].includes(r.status)&&<AcademicRequest mode="mark" id={r.session_id} current={r.status}/>}
        {r.class_sessions?.status==="completed"&&r.status==="absent"&&<OperationForm kind="excuse" student={id} resource={r.session_id}/>}
      </article>}
    </StudyList>
  </StudyPage>;
}
