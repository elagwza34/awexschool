import {AdminRecords} from "@/dashboards/admin/components/admin-records";
import {queueWindow} from "@/dashboards/admin/components/admin-list-query";
import {TransferInstruction} from "@/features/teachers/review-form";
import {getAccount,sessionClient} from "@/lib/supabase/server";
import {RemedialFee} from "./remedial-fee";
import {revalidatePath} from "next/cache";
import {parseOperationTime} from "@/features/sessions/session-time";

async function issue(_:string,data:FormData){
  "use server";
  if(!(await getAccount())?.roles.includes("admin")) return "غير مصرح";
  const [id,teacher]=String(data.get("scope")).split(":");
  const minor=String(data.get("minor"));
  const start=String(data.get("start")), end=String(data.get("end")||"");
  const local=/^\d{4}-\d\d-\d\dT\d\d:\d\d$/;
  if(!local.test(start)||(end&&!local.test(end))||!(/^[1-9]\d{0,18}$/).test(minor)) return "راجع المبلغ والتوقيت";
  const begins=parseOperationTime(start), expires=end?parseOperationTime(end):null;
  if(!begins||(end&&!expires)) return "توقيت القاهرة غير صالح";
  const result=await (await sessionClient(true))?.rpc("issue_remedial_fee",{
    p_class:id,p_teacher:teacher,p_minor:minor,p_start:begins,
    p_end:expires,p_reason:data.get("reason")
  });
  if(!result?.data||result.error) return "تعذر الإصدار. تحقق من التفويض والمدرس وأن الفترة مستقبلية ولا تتداخل مع اتفاقية أخرى.";
  revalidatePath("/teacher/finance");
  return "صدرت الاتفاقية بانتظار موافقة المدرس.";
}
import {money,timestamp} from "@/features/teachers/workspace";

type Row={earning:string;teacher:string;course:string;course_title:string;display_name:string;title:string;
  starts_at:string;amount:string;approved_at:string|null;settlement:string|null;ends_at:string|null;
  payout:string|null;days:number|null;prepared_by_me:boolean};

export async function SettlementQueue({query}:{query:object}){
  const db=await sessionClient();
  const result=await db?.rpc("finance_session_queue");
  const options=await db?.rpc("remedial_fee_options");
  if(!Array.isArray(result?.data)) return <p role="status">تعذر تحميل مستحقات الحصص.</p>;
  const list=queueWindow<Row>(result.data,query,"settlement",r=>[r.display_name,r.course_title,r.title,r.earning,r.settlement,r.payout].join(" "));
  return <section className="soft-card space-y-3 p-4">
    <h2 className="font-bold">مستحقات الحصص المفتوحة</h2>
    {options?.error ? <p role="alert">تعذر تحميل فصول التقوية.</p> :
      Array.isArray(options?.data)&&options.data.length>0&&<RemedialFee options={options.data} issue={issue}/>}
    <AdminRecords label="مستحقات الحصص" scope="settlement" search="المدرس أو المقرر أو مرجع التسوية" total={list.total} detailSize="xl"
      columns={[{label:"المدرس",sort:"name"},{label:"المقرر"},{label:"الحصة"},{label:"التاريخ"},{label:"المستحق",numeric:true},{label:"الحالة"}]}
      rows={list.rows.map(r=>({id:r.earning,title:r.display_name,cells:[r.display_name,r.course_title,r.title,timestamp(r.starts_at),money(BigInt(r.amount)),r.payout?"تأكيد التحويل":r.settlement?"اعتماد الصرف":r.approved_at?"معتمد":"مراجعة التنفيذ"],details:<article key={r.earning} className="break-words border-t py-3">
      <h3>{r.display_name} · {r.course_title} · {r.title} · {timestamp(r.starts_at)}</h3>
      <p>{money(BigInt(r.amount))} · {r.payout?"بانتظار تسجيل التحويل المؤكد من مسؤول آخر":
        r.settlement?r.prepared_by_me?"بانتظار اعتماد مسؤول آخر":"بانتظار اعتماد الصرف":
        !r.approved_at?"راجع أدلة التنفيذ والحضور قبل اعتماد المستحق":
        r.days?"دورية التسوية بالأيام "+r.days:"اضبط دورية التسوية"}</p>
      <p>معرّف المستحق <bdi>{r.earning}</bdi></p>
      {!r.days&&<p>المدرس <bdi>{r.teacher}</bdi> · المقرر <bdi>{r.course}</bdi></p>}
      {r.settlement&&<p>التسوية <bdi>{r.settlement}</bdi> · نهاية الفترة {r.ends_at&&timestamp(r.ends_at)}</p>}
      {r.payout&&<p>معرّف الصرف <bdi>{r.payout}</bdi></p>}
      {r.payout&&<TransferInstruction payout={r.payout}/>}
    </article>}))}/>
  </section>;
}
