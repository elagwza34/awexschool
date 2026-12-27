import {TransferTerms} from "@/features/enrollments/transfer-terms";
import {IndicatorSettings} from "@/features/reporting/indicator-settings";
import Link from "next/link";
import {ClosureForm} from "@/features/enrollments/closure-form";
import Image from "next/image";
import {VerifiedContact} from "@/features/enrollments/verified-contact";
import {LearnerRecord} from "@/features/enrollments/learner-record";
import {AcademicRequest} from "./academic-request";
import {sessionClient} from "@/lib/supabase/server";
import { OperationForm } from "./operation-form";
import { operationLabels } from "./operation-labels";
import { timestamp } from "./workspace";

type Row={canChoose?:boolean;original?:string;desired?:string;escalated?:string;choice?:string;id:string;actor:string;learner?:string;title?:string;kind:keyof typeof operationLabels;at:string;reviewed?:string;
  body:string;recommendation?:string;decision:boolean|null;reply?:string;obligations?:{groups:number;classes:number;sessions:number;unpaid:number}};
export async function OperationHistory({view,student,resource,kind,service}:{view:"self"|"admin"|"teacher"|"family"|"executor";student?:string;resource?:string;service?:boolean;kind?:Row["kind"]}){
  const db=await sessionClient();
  const result=await db?.rpc("operation_history",{p_view:view,p_student:student??null,p_resource:resource??null});
  if(!Array.isArray(result?.data)) return <p role="status">تعذر تحميل سجل المتابعة.</p>;
  const offers=view==="family"&&kind==="recommend"?await db?.rpc("recommended_bookings"):null;
  const options:{request:string;classId:string;title:string}[]=Array.isArray(offers?.data)?offers.data:[];
  const details=kind==="learner_record"?await db?.rpc("learner_private_versions"):null;
  type Detail={id:string;official:string;track:string;grade:string;birth:string;phone?:string;email?:string;photo?:string;decision?:boolean;verified_at?:string};
  const versions:Detail[]=Array.isArray(details?.data)?details.data:[];
  const latest=versions.find(v=>v.decision);
  const rows:Row[]=result.data.filter((r:Row)=>service ? !["student_closure","termination","inquiry","recommend","excuse","learner_record","transfer","attendance_review"].includes(r.kind) : !kind||r.kind===kind);
  if(!rows.length&&view!=="admin") return null;
  return <section className="soft-card space-y-3 p-4">
    <h2 className="font-bold">{view==="admin"?"مراجعة الطلبات والقرارات":view==="family"?"تقارير وملاحظات الطالب":"سجل المتابعة والردود"}</h2>
    {!rows.length&&<p>لا توجد طلبات.</p>}
    {rows.map(r=><article className="space-y-1 border-t py-3" key={r.id}>
      <h3 className="font-semibold">{operationLabels[r.kind]} · {r.title??r.actor}</h3>
      <p>{r.actor} {r.learner} · {timestamp(r.at)}</p>
      <p className="whitespace-pre-wrap break-words">{r.body}</p>
      {versions.filter(v=>v.id===r.id).map(v=><div key={v.id} className="space-y-2">
       {v.photo&&<Image alt="صورة الملف المطلوبة" width={96} height={96} src={"data:image/png;base64,"+v.photo} unoptimized/>}
       <p>{v.official} · {v.birth} · {v.grade} · {v.track==="languages"?"لغات":"عربي"}</p>
       {(v.email||v.phone)&&<p>بيانات التواصل {v.verified_at?"المؤكدة":"المطلوبة"} · {v.email} {v.phone}</p>}
       {view==="self"&&latest?.id===v.id&&!v.verified_at&&(v.email||v.phone)&&<VerifiedContact id={v.id} email={v.email} phone={v.phone}/>}
      </div>)}
      {r.original&&r.desired&&<p>من {mark(r.original)} إلى {mark(r.desired)}</p>}
      {view==="family"&&r.kind==="recommend"&&r.canChoose&&<>
        <p>{r.choice==="saved"?"محفوظ":r.choice==="interested"?"مهتم بالحجز":r.choice==="declined"?"تم رفض الترشيح":""}</p>
        {r.choice==="interested"&&kind==="recommend"&&(!options.some(x=>x.request===r.id)?<p>لا توجد حصة متاحة للحجز ضمن عضوياتك المطابقة الآن.</p>:options.filter(x=>x.request===r.id).map(x=><Link key={x.classId} className="block py-2 underline" href={"/student/remedial-classes?class="+x.classId+"#booking-"+x.classId}>اختيار حصص · {x.title}</Link>))}
        <AcademicRequest mode="choice" id={r.id} current={r.choice}/>
      </>}
      {r.obligations&&<p>مجموعات نشطة {r.obligations.groups} · فصول {r.obligations.classes} · حصص مجدولة {r.obligations.sessions} · قيود لم تُصرف {r.obligations.unpaid}. الاعتماد لا يوقف الحساب تلقائيًا.</p>}
      {r.recommendation&&<p>توصية المدرس · {r.recommendation}</p>}
      {r.reviewed?<p>{r.decision?r.kind==="transfer"&&r.body.startsWith("مراجعة شروط نقل مختلفة دون تنفيذ · ")?"تمت المراجعة":"معتمد":"مرفوض"} · {timestamp(r.reviewed)} · {r.reply}</p>:
        r.kind==="attendance_review"&&view==="executor"&&!r.recommendation?<AcademicRequest mode="review" id={r.id}/>:
        r.kind==="attendance_review"&&r.recommendation&&view==="self"?r.escalated?<p>قيد مراجعة الإدارة</p>:<AcademicRequest mode="escalate" id={r.id}/>:
        r.kind==="excuse"&&!r.recommendation&&view==="executor"?<OperationForm id={r.id} recommendation/>:
        r.kind==="excuse"&&!r.recommendation&&view==="admin"?<p>بانتظار توصية المدرس</p>:
        view==="admin"&&r.kind==="transfer"&&r.body.startsWith("مراجعة شروط نقل مختلفة دون تنفيذ · ")?<TransferTerms request={r.id}/>:view==="admin"?<OperationForm id={r.id}/>:r.kind!=="internal"&&<p>قيد المراجعة</p>}
    </article>)}
  </section>;
}

export async function AdminOperations(){
  const policy=await (await sessionClient())?.rpc("student_indicator_policy",{p_student:null});
  const rules=await (await sessionClient())?.rpc("followup_rules");
  return <>{rules?.data&&!policy?.error&&<IndicatorSettings key={policy?.data?.revision??0} policy={policy?.data??null}/>}{rules?.data&&<section className="soft-card p-4"><OperationForm policy={rules.data}/></section>}
    <OperationHistory view="admin" service/></>;
}

function mark(value:string){return value==="present"?"حاضر":value==="late"?"متأخر":"غائب";}

export async function StudentRollover(){
 const result=await (await sessionClient())?.rpc("learner_record_options");
 if(result?.error)return <p role="alert">تعذّر تحميل بيانات الترحيل السنوي.</p>;
 return result?.data?<LearnerRecord data={result.data} admin year={Number(new Intl.DateTimeFormat("en",{timeZone:"Africa/Cairo",year:"numeric"}).format(new Date()))}/>:null;
}

export async function LearnerRecords(){
 const db=await sessionClient();
 const options=await db?.rpc("learner_record_options");
 const closure=await db?.rpc("closure_summary");
 type Case={id:string;name:string;student:string;body:string;decision:boolean|null;reply:string;executed:string;holds?:{access:number;orders:number;refunds:number;cases:number;roles:number}};
 const cases:Case[]=Array.isArray(closure?.data)?closure.data:[];
 return <>
  {options?.data&&<LearnerRecord data={options.data} year={Number(new Intl.DateTimeFormat("en",{timeZone:"Africa/Cairo",year:"numeric"}).format(new Date()))}/>}
  <OperationHistory view="self" kind="learner_record"/>
  {Array.isArray(closure?.data)&&<details className="soft-card p-4">
   <summary className="cursor-pointer py-2 font-bold">طلب إغلاق الحساب</summary>
   {cases.map(c=><article key={c.id} className="my-2 border-t py-2">
    <p>{c.name} · {c.student.slice(0,8)} · {c.body}</p>
    {c.holds&&<p>وصول نشط {c.holds.access} · التزامات {c.holds.orders} · استرداد {c.holds.refunds} · حالات مفتوحة {c.holds.cases} · أدوار أخرى {c.holds.roles}</p>}
    <p>{c.executed?"تم الإغلاق":c.decision===null?"بانتظار المراجعة":c.decision?"بانتظار تأكيد الطالب":"مرفوض"} {c.reply}</p>
    {c.decision&&!c.executed&&<ClosureForm mode="finish" id={c.id}/>}
   </article>)}
   {!cases.some(c=>c.decision!==false)&&<ClosureForm mode="close"/>}
  </details>}
 </>;
}
