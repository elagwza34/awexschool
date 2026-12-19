import {sessionClient} from "@/lib/supabase/server";
import { OperationForm } from "./operation-form";
import { operationLabels } from "./operation-labels";
import { timestamp } from "./workspace";

type Row={id:string;actor:string;learner?:string;title?:string;kind:keyof typeof operationLabels;at:string;reviewed?:string;
  body:string;recommendation?:string;decision:boolean|null;reply?:string;obligations?:{groups:number;classes:number;sessions:number;unpaid:number}};
export async function OperationHistory({view,student,resource,kind,service}:{view:"admin"|"teacher"|"family"|"executor";student?:string;resource?:string;service?:boolean;kind?:Row["kind"]}){
  const db=await sessionClient();
  const result=await db?.rpc("operation_history",{p_view:view,p_student:student??null,p_resource:resource??null});
  if(!Array.isArray(result?.data)) return <p role="status">تعذر تحميل سجل المتابعة.</p>;
  const rows:Row[]=result.data.filter((r:Row)=>service ? !["termination","inquiry","recommend","excuse"].includes(r.kind) : !kind||r.kind===kind);
  if(!rows.length&&view!=="admin") return null;
  return <section className="soft-card space-y-3 p-4">
    <h2 className="font-bold">{view==="admin"?"مراجعة الطلبات والقرارات":view==="family"?"تقارير وملاحظات الطالب":"سجل المتابعة والردود"}</h2>
    {!rows.length&&<p>لا توجد طلبات.</p>}
    {rows.map(r=><article className="space-y-1 border-t py-3" key={r.id}>
      <h3 className="font-semibold">{operationLabels[r.kind]} · {r.title??r.actor}</h3>
      <p>{r.actor} {r.learner} · {timestamp(r.at)}</p>
      <p className="whitespace-pre-wrap break-words">{r.body}</p>
      {r.obligations&&<p>مجموعات نشطة {r.obligations.groups} · فصول {r.obligations.classes} · حصص مجدولة {r.obligations.sessions} · قيود لم تُصرف {r.obligations.unpaid}. الاعتماد لا يوقف الحساب تلقائيًا.</p>}
      {r.recommendation&&<p>توصية المدرس · {r.recommendation}</p>}
      {r.reviewed?<p>{r.decision?"معتمد":"مرفوض"} · {timestamp(r.reviewed)} · {r.reply}</p>:
        r.kind==="excuse"&&!r.recommendation&&view==="executor"?<OperationForm id={r.id} recommendation/>:
        r.kind==="excuse"&&!r.recommendation&&view==="admin"?<p>بانتظار توصية المدرس</p>:
        view==="admin"?<OperationForm id={r.id}/>:!["internal","shared"].includes(r.kind)&&<p>قيد المراجعة</p>}
    </article>)}
  </section>;
}

export async function AdminOperations(){
  const rules=await (await sessionClient())?.rpc("followup_rules");
  return <>{rules?.data&&<section className="soft-card p-4"><OperationForm policy={rules.data}/></section>}
    <OperationHistory view="admin" service/></>;
}
