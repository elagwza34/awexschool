import {AdminRecords} from "@/dashboards/admin/components/admin-records";
import {listWindow,queueQuery,anyText} from "@/dashboards/admin/components/admin-list-query";
import { sessionClient } from "@/lib/supabase/server";
import { Button } from "@/shared/components/ui/button";
import { reviewTeacherParent } from "./enable-teacher-parent";

type RequestRow = {id:string; teacher_name:string; email:string; requested_at:string};

export async function TeacherParentQueue({message,query}:{query:object;message?:string}) {
  const {term,pattern,start,end,ascending}=listWindow(queueQuery(query,"parentRole"));
  let request=(await sessionClient())?.rpc("teacher_parent_queue",{},{count:"exact"}).order("teacher_name",{ascending}).order("id").range(start,end);
  if(term)request=request?.or(anyText(["teacher_name","email"],pattern));
  const result=await request;
  if (!result || result.error || !Array.isArray(result.data)) {
    return <p role="alert">تعذر تحميل طلبات إضافة دور ولي الأمر.</p>;
  }
  return <section className="soft-card space-y-4 p-5">
    <h2 className="text-lg font-bold">طلبات إضافة دور ولي الأمر</h2>
    {message==="role-reviewed" && <p role="status">تم تسجيل قرار الإدارة.</p>}
    {message==="role-failed" && <p role="alert">تعذر تسجيل القرار. راجع حالة الطلب وأهلية المدرس.</p>}
    <AdminRecords label="طلبات إضافة دور ولي الأمر" scope="parentRole" total={result.count} search="اسم المدرس أو البريد"
      columns={[{label:"المدرس",sort:"name"},{label:"البريد"},{label:"التقديم"}]}
      rows={result.data.map((row:RequestRow)=>({id:row.id,title:row.teacher_name,cells:[row.teacher_name,row.email,new Date(row.requested_at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})],actions:<form key={row.id} action={reviewTeacherParent}
      className="flex flex-wrap items-center gap-3 border-t pt-3">
      <input type="hidden" name="request" value={row.id}/>

      <Button type="submit" name="decision" value="approve">موافقة</Button>
      <Button type="submit" name="decision" value="reject" variant="outline">رفض</Button>
    </form>}))}/>
  </section>;
}
