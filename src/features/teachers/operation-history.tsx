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
  const rows:Row[]=result.data.filter((r:Row)=>service ? !["termination","inquiry","recommend","excuse","learner_record","transfer","attendance_review"].includes(r.kind) : !kind||r.kind===kind);
  if(!rows.length&&view!=="admin") return null;
  return <section className="soft-card space-y-3 p-4">
    <h2 className="font-bold">{view==="admin"?"مراجعة الطلبات والقرارات":view==="family"?"تقارير وملاحظات الطالب":"سجل المتابعة والردود"}</h2>
    {!rows.length&&<p>لا توجد طلبات.</p>}
    {rows.map(r=><article className="space-y-1 border-t py-3" key={r.id}>
      <h3 className="font-semibold">{operationLabels[r.kind]} · {r.title??r.actor}</h3>
      <p>{r.actor} {r.learner} · {timestamp(r.at)}</p>
      <p className="whitespace-pre-wrap break-words">{r.body}</p>
      {r.original&&r.desired&&<p>من {mark(r.original)} إلى {mark(r.desired)}</p>}
      {view==="family"&&r.kind==="recommend"&&r.canChoose&&<>
        <p>{r.choice==="saved"?"محفوظ":r.choice==="interested"?"مهتم بالحجز":r.choice==="declined"?"تم رفض الترشيح":""}</p>
        <AcademicRequest mode="choice" id={r.id} current={r.choice}/>
      </>}
      {r.obligations&&<p>مجموعات نشطة {r.obligations.groups} · فصول {r.obligations.classes} · حصص مجدولة {r.obligations.sessions} · قيود لم تُصرف {r.obligations.unpaid}. الاعتماد لا يوقف الحساب تلقائيًا.</p>}
      {r.recommendation&&<p>توصية المدرس · {r.recommendation}</p>}
      {r.reviewed?<p>{r.decision?"معتمد":"مرفوض"} · {timestamp(r.reviewed)} · {r.reply}</p>:
        r.kind==="attendance_review"&&view==="executor"&&!r.recommendation?<AcademicRequest mode="review" id={r.id}/>:
        r.kind==="attendance_review"&&r.recommendation&&view==="self"?r.escalated?<p>قيد مراجعة الإدارة</p>:<AcademicRequest mode="escalate" id={r.id}/>:
        r.kind==="excuse"&&!r.recommendation&&view==="executor"?<OperationForm id={r.id} recommendation/>:
        r.kind==="excuse"&&!r.recommendation&&view==="admin"?<p>بانتظار توصية المدرس</p>:
        view==="admin"?<OperationForm id={r.id}/>:r.kind!=="internal"&&<p>قيد المراجعة</p>}
    </article>)}
  </section>;
}

export async function AdminOperations(){
  const rules=await (await sessionClient())?.rpc("followup_rules");
  return <>{rules?.data&&<section className="soft-card p-4"><OperationForm policy={rules.data}/></section>}
    <OperationHistory view="admin" service/></>;
}

function mark(value:string){return value==="present"?"حاضر":value==="late"?"متأخر":"غائب";}

export async function LearnerRecords({admin=false}:{admin?:boolean}){
 const db=await sessionClient();
 const options=await db?.rpc("learner_record_options");
 return <>
  {options?.data&&<LearnerRecord data={options.data} admin={admin} year={Number(new Intl.DateTimeFormat("en",{timeZone:"Africa/Cairo",year:"numeric"}).format(new Date()))}/>}
  <OperationHistory view={admin?"admin":"self"} kind="learner_record"/>
 </>;
}
