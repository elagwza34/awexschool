import { sessionClient } from "@/lib/supabase/server";
import { Button } from "@/shared/components/ui/button";
import { reviewTeacherParent } from "./enable-teacher-parent";

type RequestRow = {id:string; teacher_name:string; email:string; requested_at:string};

export async function TeacherParentQueue({message}:{message?:string}) {
  const result = await (await sessionClient())?.rpc("teacher_parent_queue");
  if (!result || result.error || !Array.isArray(result.data)) {
    return <p role="alert">تعذر تحميل طلبات إضافة دور ولي الأمر.</p>;
  }
  return <section className="soft-card space-y-4 p-5">
    <h2 className="text-lg font-bold">طلبات إضافة دور ولي الأمر</h2>
    {message==="role-reviewed" && <p role="status">تم تسجيل قرار الإدارة.</p>}
    {message==="role-failed" && <p role="alert">تعذر تسجيل القرار. راجع حالة الطلب وأهلية المدرس.</p>}
    {!result.data.length && <p>لا توجد طلبات قيد المراجعة.</p>}
    {result.data.map((row:RequestRow)=><form key={row.id} action={reviewTeacherParent}
      className="flex flex-wrap items-center gap-3 border-t pt-3">
      <input type="hidden" name="request" value={row.id}/>
      <div className="min-w-0 flex-1 basis-64 break-words">
        <strong>{row.teacher_name}</strong> · <bdi>{row.email}</bdi>
        <p>{new Date(row.requested_at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</p>
      </div>
      <Button type="submit" name="decision" value="approve">موافقة</Button>
      <Button type="submit" name="decision" value="reject" variant="outline">رفض</Button>
    </form>)}
  </section>;
}
