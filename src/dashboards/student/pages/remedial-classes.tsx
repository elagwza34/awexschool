import {OperationHistory} from "@/features/teachers/operation-history";
import Link from "next/link";
import {studentContext} from "@/features/enrollments/student-study";
import {openRemedialConversation} from "@/features/remedial-classes/actions";
import {SessionBooking} from "@/features/remedial-classes/booking-panel";
import {StudyPage,StudyList,action} from "../study-list";

export default async function Remedial({searchParams}:{searchParams:Promise<{class?:string;state?:string}>}) {
  const {db,id}=await studentContext();
  const query=await searchParams;
  const memberships=await db?.from("remedial_memberships").select("class_id").eq("student_id",id).is("removed_at",null);
  const ids=memberships?.data?.map(row=>row.class_id);
  const classes=ids?.length ? await db?.from("remedial_classes").select("id,name,description,starts_on,ends_on").in("id",ids) : null;
  const rows=!ids||memberships?.error ? null : ids.length ? classes?.data??null : [];
  return <StudyPage title="فصول التقوية" href="/student/reports" label="نتائج التقييم">
    <OperationHistory view="family" student={id} kind="recommend"/>
    {query.state&&<p role="alert">تعذّر إتمام الطلب. تحقق من الحجز والعضوية قبل إعادة المحاولة.</p>}
    <StudyList items={rows} empty="لا توجد عضويات تقوية نشطة.">
      {row=><article id={"booking-"+row.id} key={row.id} className="soft-card space-y-3 p-5">
        <h2 className="font-bold">{row.name}</h2>
        <p>{row.description}</p>
        <form action={openRemedialConversation}><input type="hidden" name="class" value={row.id}/>
          <button className={action}>محادثة الفصل</button></form>
        {query.class===row.id?<SessionBooking classId={row.id}/>:
          <Link className="inline-flex min-h-11 items-center text-primary underline" href={"/student/remedial-classes?class="+row.id}>عرض حصص الحجز</Link>}
      </article>}
    </StudyList>
  </StudyPage>;
}
