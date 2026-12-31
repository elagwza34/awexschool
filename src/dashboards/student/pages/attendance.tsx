import { FilterForm } from "@/shared/components/ui/responsive-filters";
import {AcademicRequest} from "@/features/teachers/academic-request";
import {OperationHistory} from "@/features/teachers/operation-history";
import {parseCairoSessionStart} from "@/features/sessions/session-time";
import Link from "next/link";
import {studentContext} from "@/features/enrollments/student-study";
import {OperationForm} from "@/features/teachers/operation-form";
import {isUuid} from "@/features/attendance/attendance-data";
import {StudyList,StudyPage,cairo} from "../study-list";
import {officialAttendance} from "@/features/attendance/student-summary";

const labels: Record<string,string>={present:"حاضر",late:"متأخر",absent:"غائب",excused:"غياب بعذر معتمد"};
type RecordRow={session_id:string;status:string;teacher_reviewed_at:string|null;class_sessions:{title:string;starts_at:string;status:string}|null};

export default async function StudentAttendance({searchParams}:{searchParams:Promise<{session?:string;from?:string;until?:string}>}) {
  const {db,id}=await studentContext();
  const {session,from="",until=""}=await searchParams;
  const dateOk=(value:string)=>typeof value==="string"&&(!value||(/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().startsWith(value)));
  const valid=(session===undefined || (typeof session==="string" && isUuid(session)))&&dateOk(from)&&dateOk(until)&&(!from||!until||from<=until);
  const details=valid?db?.from("session_attendance")
    .select(from||until?"session_id,status,teacher_reviewed_at,class_sessions!inner(title,starts_at,status)":"session_id,status,teacher_reviewed_at,class_sessions(title,starts_at,status)")
    .eq("student_id",id).order("marked_at",{ascending:false}).limit(100):null;
  if(details&&session)details.eq("session_id",session);
  const midnight=(day:string)=>parseCairoSessionStart(day+"T00:00")??parseCairoSessionStart(day+"T01:00");
  if(details&&from)details.gte("class_sessions.starts_at",midnight(from));
  if(details&&until){
    const after=new Date(Date.parse(until)+86400000).toISOString().split("T")[0];
    details.lt("class_sessions.starts_at",midnight(after));
  }
  const [result,totals]=await Promise.all([details,valid?db?.rpc("student_attendance_totals",{
    p_from:from||null,p_until:until||null,p_session:session??null
  }):null]);
  const rows=result?.error?null:result?.data as unknown as RecordRow[]|undefined;
  const summary=officialAttendance(totals?.data);
  return <StudyPage title="الحضور والغياب">
    <FilterForm keys={["from","until"]} className="soft-card grid gap-3 p-4 sm:grid-cols-3">
      <label>من تاريخ<input className="field" type="date" name="from" defaultValue={valid?from:""}/></label>
      <label>حتى تاريخ<input className="field" type="date" name="until" defaultValue={valid?until:""}/></label>
      <button className="min-h-11 underline">تصفية السجلات</button>
    </FilterForm>
    {!valid&&<p role="alert">راجع التاريخ أو رابط الحصة.</p>}
    <OperationHistory view="self" kind="attendance_review"/>
    {valid&&!summary&&<p role="alert">تعذر حساب الحضور.</p>}
    {summary && <div className="soft-card space-y-2 p-5">
      <h2 className="font-bold">نسبة الحضور {summary.resolved<summary.eligible?"المؤقتة":""} للحصص المؤهلة</h2>
      <strong className="text-2xl">{summary.percent}</strong>
      <p>اكتمال التسجيل {summary.completion} · {summary.resolved} من {summary.eligible}</p>
      <p>التفاصيل تعرض أحدث ١٠٠ سجل مطابق.</p>
      <p>حاضر {summary.present} · متأخر {summary.late} · غائب {summary.absent} · بعذر {summary.excused}</p>
      <p>المتأخر محسوب ضمن الحضور. الأعذار المعتمدة والحالات غير المحسومة مستبعدة.</p>
    </div>}
    {session&&<Link className="inline-flex min-h-11 items-center underline" href="/student/attendance">كل السجلات</Link>}
    <StudyList items={rows??null} empty="لا توجد سجلات متاحة.">
      {r=><article key={r.session_id} className="soft-card space-y-3 p-5">
        <h2 className="font-bold">{r.class_sessions?.title??"حصة دراسية"}</h2>
        {r.class_sessions&&<p>{cairo.format(new Date(r.class_sessions.starts_at))}</p>}
        <p>{r.class_sessions?.status==="completed" ? (r.teacher_reviewed_at||r.status==="excused")?labels[r.status]??"قيد المراجعة":"قيد المراجعة" : "خارج النسبة"}</p>
        {r.class_sessions?.status==="completed"&&r.teacher_reviewed_at&&["present","absent","late"].includes(r.status)&&<AcademicRequest mode="mark" id={r.session_id} current={r.status}/>}
        {r.class_sessions?.status==="completed"&&r.teacher_reviewed_at&&r.status==="absent"&&<OperationForm kind="excuse" student={id} resource={r.session_id}/>}
      </article>}
    </StudyList>
  </StudyPage>;
}
