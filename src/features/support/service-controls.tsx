import {getAccount,sessionClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";
import {timestamp} from "@/features/teachers/workspace";

const categories={general:"عام",technical:"دعم فني",registration:"التسجيل",enrollment:"الاشتراك"};
type Calendar={first:number;solution:number;days:number[];opens:string;closes:string;holidays:string[];warn?:number;next?:number;recipient?:string};
type Rule={category:keyof typeof categories;hours:number;closure:number;priority:string;calendar?:Calendar};
type Ticket={id:string;title:string;service_category:keyof typeof categories;priority:string;escalate_at?:string;assigned_staff_id?:string;
  responded_at?:string;response_due?:string;solution_due?:string;waiting_since?:string};
type Staff={id:string;name:string;role:string};

async function update(form:FormData){
  "use server";
  if(!(await getAccount())?.roles.includes("admin")) redirect("/account");
  const db=await sessionClient(true);
  const response=form.has("levels")?await db?.rpc("configure_service_levels",{
    p_category:form.get("category"),p_warn:Number(form.get("warn")),p_next:Number(form.get("next")),p_recipient:form.get("recipient")
  }):form.has("calendar")?await db?.rpc("configure_calendar",{
    p_category:form.get("category"),p_first:Number(form.get("first")),p_solution:Number(form.get("solution")),
    p_days:form.getAll("day").map(Number),p_opens:form.get("opens"),p_closes:form.get("closes"),
    p_holidays:String(form.get("holidays")??"").split(/[\s,،]+/).filter(Boolean)
  }):form.has("ticket")?await db?.rpc("review_service_assignment",{
    p_ticket:form.get("ticket"),p_staff:form.get("staff"),p_priority:form.get("priority"),p_reason:form.get("reason")
  }):await db?.rpc("configure_service",{
    p_category:form.get("category"),p_hours:Number(form.get("hours")),p_closure:Number(form.get("closure")),p_priority:form.get("priority")
  });
  revalidatePath("/admin/service");
  redirect("/admin/service?message="+(response?.data===true?"sla-saved":"sla-failed"));
}

function Priority({value}:{value?:string}){
  return <label>الأولوية<select name="priority" className="field" defaultValue={value}>
    <option value="standard">عادية</option><option value="urgent">عاجلة</option>
  </select></label>;
}

export async function ServiceControls({message}:{message?:string}){
  const result=await (await sessionClient())?.rpc("service_queue_controls");
  if(!result?.data) return <p role="status">تعذر تحميل إعدادات المتابعة.</p>;
  const {rules,tickets,staff}=result.data as {rules:Rule[]|null;tickets:Ticket[]|null;staff:Staff[]|null};
  return <section className="soft-card grid gap-3 p-4">
    <h2 className="font-bold">توزيع طلبات الدعم ومهل المتابعة</h2>
    {message==="sla-saved"&&<p role="status">تم الحفظ.</p>}
    {message==="sla-failed"&&<p role="alert">تعذر الحفظ. تحقق من الصلاحيات وحالة الطلب.</p>}
    <details><summary>سياسات الطلبات الجديدة بالساعات</summary>
      {Object.entries(categories).map(([key,label])=>{
        const rule=rules?.find(r=>r.category===key);
        return <form key={key} action={update} className="grid items-end gap-2 border-t py-3 md:grid-cols-4">
          <input type="hidden" name="category" value={key}/>
          <label>{label} · التصعيد<input className="field" name="hours" type="number" min={1} required defaultValue={rule?.hours}/></label>
          <label>الإغلاق بعد الحل<input className="field" name="closure" type="number" min={1} required defaultValue={rule?.closure}/></label>
          <Priority value={rule?.priority}/><button className="min-h-11 underline">حفظ سياسة {label}</button>
        </form>;
      })}
    </details>
    <details><summary>تقويم الرد والحل للطلبات الجديدة</summary>
      <p>اضبط سياسة القسم أولًا. الأولوية العاجلة تعمل طوال اليوم. ساعات العمل بتوقيت القاهرة.</p>
      {rules?.map(({category,calendar})=><form key={category} action={update} className="grid gap-3 border-t py-3 md:grid-cols-2">
        <input type="hidden" name="category" value={category}/><input type="hidden" name="calendar" value="1"/>
        <h3 className="md:col-span-2">{categories[category]}</h3>
        <label>الرد الأول بالدقائق<input type="number" className="field" name="first" min={1} required defaultValue={calendar?.first}/></label>
        <label>الحل بالدقائق<input type="number" className="field" name="solution" min={1} required defaultValue={calendar?.solution}/></label>
        <label>بداية الدوام<input className="field" type="time" name="opens" required defaultValue={calendar?.opens.slice(0,5)}/></label>
        <label>نهاية الدوام<input className="field" type="time" name="closes" required defaultValue={calendar?.closes.slice(0,5)}/></label>
        <fieldset className="flex flex-wrap gap-3"><legend>أيام الدوام</legend>
          {["الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت","الأحد"].map((day,i)=>
            <label key={day}><input type="checkbox" name="day" value={i+1} defaultChecked={calendar?.days.includes(i+1)}/> {day}</label>)}
        </fieldset>
        <label>العطلات، تاريخ لكل سطر بصيغة YYYY-MM-DD<textarea name="holidays" dir="ltr" className="field" defaultValue={calendar?.holidays.join("\n")}/></label>
        <button className="min-h-11 underline">حفظ تقويم {categories[category]}</button>
      </form>)}
    </details>
    <details><summary>مراحل التصعيد للطلبات الجديدة</summary>
      <p>اضبط التقويم أولًا. بعد تعديل التقويم أعد اعتماد مراحل التصعيد. يصل التنبيه للموظف، ثم التصعيد للمدير عند التجاوز، ثم للمسؤول المحدد.</p>
      {rules?.map(({category,calendar})=>calendar&&<form key={category} action={update} className="grid gap-3 border-t py-3">
        <input type="hidden" name="levels" value="yes"/>
        <input type="hidden" name="category" value={category}/>
        <label>مدة التنبيه قبل المهلة بالدقائق<input className="field" type="number" min="1" max={calendar.first-1} name="warn" required defaultValue={calendar.warn}/></label>
        <label>دقائق العمل بعد التصعيد للمدير<input className="field" type="number" min="1" name="next" required defaultValue={calendar.next}/></label>
        <label>معرّف مسؤول الإدارة للمستوى التالي<input className="field" name="recipient" required defaultValue={calendar.recipient}/></label>
        <button className="min-h-11 underline">اعتماد تصعيد {categories[category]}</button>
      </form>)}
    </details>
    {tickets?.map(ticket=><form key={ticket.id} action={update} className="grid gap-2 border-t pt-2 md:grid-cols-4">
      {ticket.response_due&&<p className="md:col-span-4">مهلة الرد {timestamp(ticket.response_due)}
        {ticket.responded_at&&" · تم الرد "+timestamp(ticket.responded_at)}
        {ticket.waiting_since?" · انتظار معلومات من مقدم الطلب":ticket.solution_due?" · مهلة الحل "+timestamp(ticket.solution_due):""}</p>}
      <input type="hidden" name="ticket" value={ticket.id}/>
      <p>{ticket.title} · {categories[ticket.service_category]}<br/>{ticket.escalate_at?"موعد التصعيد "+timestamp(ticket.escalate_at):"دون مهلة"}</p>
      <label>المسؤول<select name="staff" className="field" required defaultValue={ticket.assigned_staff_id??""}>
        <option value="" disabled>اختر المسؤول</option>
        {staff?.filter(s=>s.role===(ticket.service_category==="technical"?"support":"customer_service")).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
      </select></label>
      <Priority value={ticket.priority}/>
      <label>سبب مراجعة الأولوية أو الإسناد<input className="field" name="reason" required maxLength={500}/></label>
      <button className="min-h-11 underline">تحديث الإسناد</button>
    </form>)}
  </section>;
}
