import {sessionClient} from "@/lib/supabase/server";
import {ReviewForm} from "./review-form";

type Row={id:string;title:string;ordinal:number;original:number;maximum:number;body:string;note?:string;reply?:string;points?:number;decision:boolean|null;endorsed:boolean|null;escalated?:string;at:string};
export async function ReviewQueue({role}:{role:"admin"|"teacher"|"student"}){
 const result=await (await sessionClient())?.rpc("exam_review_list");
 if(!Array.isArray(result?.data)||!result.data.length)return null;
 return <section className="soft-card space-y-3 p-4">
  <h2 className="font-bold">اعتراضات النتائج والمحاولات التعويضية</h2>
  {result.data.map((r:Row)=><article key={r.id} className="border-t py-2">
    <h3>{r.title} · {new Date(r.at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</h3>
    <p>{r.ordinal?"سؤال "+r.ordinal+" · الدرجة الأصلية "+r.original+" من "+r.maximum:"محاولة تعويضية"}</p>
    <p className="whitespace-pre-wrap break-words">{r.body}</p>
    {r.note&&<p>مراجعة المدرس · {r.endorsed?"توصية بالموافقة":"رفض"} · {r.note}</p>}
    {r.points!=null&&<p>الدرجة المقترحة · {r.points}</p>}
    {r.decision!==null?<p>{r.decision?"تم الاعتماد":"رُفض الطلب"} · {r.reply}</p>:
      role==="student"&&r.endorsed===false&&!r.escalated?<ReviewForm mode="escalate" id={r.id}/>:
      role==="teacher"&&r.endorsed===null?<ReviewForm mode="teacher" id={r.id} maximum={r.maximum}/>:
      role==="admin"?<ReviewForm mode="admin" id={r.id} maximum={r.escalated?r.maximum:undefined}/>:
      <p>{r.endorsed||r.escalated?"قيد مراجعة الإدارة":r.endorsed===false?"رفض المدرس":"بانتظار المدرس"}</p>}
   </article>)}
 </section>;
}
