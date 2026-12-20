import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { money } from "@/features/teachers/workspace";

type Order = {id:string;booking?:string;student:string;teacher:string;title:string;group:string;day:number;time:string;amount:string};
const weekdays=["دون بديل","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت","الأحد"];

async function approve(form:FormData) {
  "use server";
  if(!(await getAccount())?.roles.includes("admin")) redirect("/account");
  const client=await sessionClient(true);
  const path="/admin/groups?tab=allocation&message=";
  const booking=String(form.get("booking")??"");
  const orders=form.getAll("order").map(String);
  const slots:Record<string,{day?:number;time?:string}>={};
  for(const id of orders){
    if(!/^[0-9a-f-]{36}$/i.test(id)) redirect(path+"allocation-error");
    const day=String(form.get("day-"+id)??"");
    const time=String(form.get("time-"+id)??"");
    if(!!day!==!!time || (day&&(!/^[1-7]$/.test(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)))) redirect(path+"allocation-slot");
    slots[id]=day?{day:Number(day),time}:{};
  }
  const first=orders[0];
  const result=form.has("capacity")
    ?await client?.rpc("set_group_capacity",{p_capacity:Number(form.get("capacity"))})
    :booking && form.get("eligible")==="yes"
      ?await client?.rpc("review_paid_booking",{p_booking:booking,p_slots:slots})
      :!booking && orders.length===1
        ?await client?.rpc("approve_group_order",{p_order:first,p_day:slots[first].day??null,p_time:slots[first].time??null})
        :null;
  revalidatePath("/account");
  revalidatePath("/finance");
  revalidatePath("/admin/groups");
  revalidatePath("/teacher","layout");
  revalidatePath("/admin/groups");
  for (const path of ["/student", "/student/groups", "/student/courses", "/student/schedule", "/student/subscriptions"]) revalidatePath(path);
  redirect(path+(result?.error?.message==="alternate_slot_required"?"allocation-slot":result?.data?"allocation-saved":"allocation-error"));
}

export async function GroupAllocation({message}:{message?:string}) {
  if(!(await getAccount())?.roles.includes("admin")) return null;
  const result=await (await sessionClient())?.rpc("group_allocation_queue");
  if(!Array.isArray(result?.data?.orders)) return <p role="status">تعذر تحميل طلبات توزيع المجموعات.</p>;
  const grouped=new Map<string,Order[]>();
  for(const order of result.data.orders as Order[]){
    const key=order.booking??order.id;
    grouped.set(key,[...(grouped.get(key)??[]),order]);
  }
  return <section className="soft-card space-y-4 p-4">
    <h2 className="font-bold">توزيع اشتراكات المجموعات</h2>
    {message==="allocation-saved"&&<p role="status">تم الحفظ.</p>}
    {message==="allocation-error"&&<p role="alert">تغيّرت الأهلية أو بيانات الطلب. راجع الدفع والتكليف.</p>}
    {message==="allocation-slot"&&<p role="alert">المجموعة ممتلئة. حدد يومًا ووقتًا بديلين متفقًا عليهما دون تعارض.</p>}
    <form className="flex flex-wrap items-end gap-3" action={approve}>
      <label>السعة الافتراضية للمجموعات الجديدة<input className="field" name="capacity" type="number" min="1" max="500" required defaultValue={result.data.capacity}/></label>
      <button className="min-h-11 underline">حفظ السعة</button>
    </form>
    {!result.data.orders.length&&<p>لا توجد اشتراكات مؤهلة تنتظر التوزيع.</p>}
    {Array.from(grouped,([id,items])=><form className="grid gap-3 border-t pt-4" action={approve} key={id}>
      {items[0].booking && <>
        <input type="hidden" name="booking" value={id}/>
        <p>حجز واحد · {items.length} مادة · <bdi className="break-all">{id}</bdi></p>
      </>}
      {items.map(o=><fieldset className="grid gap-2" key={o.id}>
        <legend>{o.student} · {o.title} · {o.teacher} · {o.group} · {money(BigInt(o.amount))}</legend>
        <input type="hidden" name="order" value={o.id}/>
        <p>الموعد الأصلي {weekdays[o.day]} · <bdi>{o.time.slice(0,5)}</bdi> بتوقيت القاهرة</p>
        <p>يُستخدم البديل عند اكتمال العدد فقط. تأكد من موافقة الطالب والمدرس عليه.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>يوم بديل<select name={"day-"+o.id} className="field">
            {weekdays.map((day,i)=><option key={day} value={i||""}>{day}</option>)}
          </select></label>
          <label>توقيت القاهرة<input className="field" name={"time-"+o.id} type="time"/></label>
        </div>
      </fieldset>)}
      {items[0].booking && <label><input type="checkbox" name="eligible" required value="yes"/> تحققت من أهلية الطالب وأوافق على تفعيل القيد والتوزيع لكل مواد الحجز معًا</label>}
      <button className="min-h-11 rounded-lg bg-primary text-white">اعتماد وتوزيع</button>
    </form>)}
  </section>;
}
