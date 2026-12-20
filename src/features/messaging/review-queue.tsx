import {ReviewReport} from "./message-report";
import { sessionClient } from "@/lib/supabase/server";
import { ReviewForm } from "./review-form";

export async function ChatReviewQueue() {
  const reports=await (await sessionClient())?.rpc("reported_message_queue");
  const result = await (await sessionClient())?.rpc("chat_review_queue");
  const stamp = new Intl.DateTimeFormat("ar-EG",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Cairo"});
  return <section className="soft-card space-y-3 p-4">
    <h2 className="font-bold">مراجعة الرسائل المحجوبة</h2>
    {reports?.error?<p role="alert">تعذر تحميل البلاغات.</p>:Array.isArray(reports?.data)&&reports.data.map((r:{id:string})=><ReviewReport key={r.id} id={r.id}/>)}
    <details><summary className="cursor-pointer py-2">إدارة تفويض المراجعة</summary><ReviewForm /></details>
    {!Array.isArray(result?.data) ? <p role="alert">تعذر تحميل قائمة المراجعة.</p> :
      !result.data.length ? <p>لا توجد رسائل متاحة لك للمراجعة.</p> :
        result.data.map((item:{id:string;created:string;has_file:boolean})=>
          <details key={item.id}><summary className="cursor-pointer py-2">رسالة قيد المراجعة · {stamp.format(new Date(item.created))}</summary>
            <ReviewForm id={item.id} file={item.has_file}/>
          </details>)}
  </section>;
}
