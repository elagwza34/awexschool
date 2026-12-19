import { sessionClient } from "@/lib/supabase/server";
import { updateAvailability } from "@/features/teachers/workspace-actions";

const days=["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
const time=(n:number)=>[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,"0")).join(":");

export async function Availability({result}:{result?:string}) {
  const client=await sessionClient();
  const rows=await client?.rpc("teacher_hours");
  return <section className="soft-card space-y-4 p-5">
    <h2 className="font-bold">توفري الأسبوعي بتوقيت القاهرة</h2>
    <p>تعديل التوفر لا يغيّر مواعيد الحصص المحجوزة.</p>
    {result==="saved"&&<p role="status">تم حفظ التوفر.</p>}
    {result==="invalid"&&<p role="alert">تعذر الحفظ. تحقق من ترتيب الوقت وعدم تداخل الفترات.</p>}
    {!Array.isArray(rows?.data)?<p role="alert">تعذر تحميل المواعيد.</p>:<>
      {rows.data.map((slot:{id:string;weekday:number;start:number;end:number})=><form key={slot.id} action={updateAvailability} className="flex flex-wrap items-center gap-3">
        {days[slot.weekday]} من {time(slot.start)} إلى {time(slot.end)}
        <button className="min-h-11 underline" name="remove" value={slot.id}>إزالة الفترة</button>
      </form>)}
      <form action={updateAvailability} className="grid gap-3 sm:grid-cols-4">
        <label>اليوم<select className="field" name="weekday">{days.map((day,i)=><option key={day} value={i}>{day}</option>)}</select></label>
        <label>من<input className="field" type="time" required name="start"/></label>
        <label>إلى<input className="field" type="time" required name="end"/></label>
        <button className="min-h-11 self-end rounded-lg bg-primary text-white">إضافة فترة</button>
      </form>
    </>}
  </section>;
}
