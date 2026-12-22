import {sessionClient} from "@/lib/supabase/server";
import {FilePayment} from "./payment-form";
import {egpMinor} from "./money";

const states={paid:"تم السداد",pending:"جاري التحقق من الدفع",review:"يتطلب مراجعة الإدارة",due:"متاح للسداد",later:"بانتظار تأكيد القسط السابق"};
type Stage={order:string;student:string;title:string;seq:number;amount:string;due:string;grace:number;state:keyof typeof states};
type Method={id:string;kind:string;label:string;instructions:string};

export async function FamilyStages({payer,methods,student}:{student?:string;payer:string;methods:Method[]}){
  const client=await sessionClient();
  const result=student?await client?.rpc("guardian_child_stages",{p_student:student}):await client?.rpc("family_stages");
  if(result?.error||!Array.isArray(result?.data))return <p role="alert">تعذر تحميل أقساط الأبناء.</p>;
  const items:Stage[]=result.data;
  if(!items.length)return null;
  const format=new Intl.DateTimeFormat("ar-EG",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Cairo"});
  const now=new Date().getTime();
  return <section className="soft-card space-y-3 p-4">
    <h3 className="font-bold">سداد أقساط الأبناء</h3>
    <p>تظهر حالة الالتزام للمخولين. يُسجّل الإيصال باسم صاحب الحساب الذي يقدّم إثبات السداد. المواعيد بتوقيت القاهرة.</p>
    {items.map(item=><details className="border-t py-3" key={item.order+":"+item.seq}>
      <summary className="cursor-pointer break-words">{item.student} · {item.title} · القسط {item.seq} · {egpMinor(item.amount)} · {states[item.state]}</summary>
      <p>الاستحقاق {format.format(new Date(item.due))} · مهلة السداد {item.grace} دقيقة</p>
      {item.state==="due"&&<>
        {Date.parse(item.due)<now&&<p>تجاوز هذا القسط موعده. راجع مهلة السداد وحالة المادة.</p>}
        {methods.length?<FilePayment order={item.order} payer={payer} methods={methods} stage={item.seq}/>:<p>لا توجد وسيلة دفع متاحة.</p>}
      </>}
    </details>)}
  </section>;
}
