import {IntakeSummary} from "@/features/teachers/intake-panels";
import Link from "next/link";
import { TeacherApplicationTime } from "@/features/teachers/teacher-application-time";
import { redirect } from "next/navigation";
import { getAccount, ownerClient } from "@/lib/supabase/server";
import { reviewTeacherApplication } from "@/features/teachers/application-actions";
import { AdminTeachersNav } from "@/features/teachers/admin-teachers-nav";

export default async function TeacherApplications({ searchParams }: { searchParams: Promise<{ status?: string; filter?: string }> }) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((role) => role === "owner" || role === "admin")) redirect("/account");
  const { status, filter } = await searchParams;
  const pendingOnly = filter === "pending";
  const query = client.from("teacher_applications").select("id, full_name, email, subject_id, details, status, teacher_user_id, created_at")
    .order("created_at", { ascending: false }).limit(50);
  const { data, error } = await (pendingOnly ? query.eq("status", "pending") : query);
  const [records,subjects,grades]=await Promise.all([
    data?.length?client.from("teacher_intake_records").select("kind,reference,details,created_at").in("reference",data.map(a=>a.id)).in("kind",["application","identity","verified","review"]):null,
    client.from("subjects").select("id,name"),client.from("grades").select("id,name")
  ]);
  const labels=new Map<string,string>([...(subjects.data??[]),...(grades.data??[])].map(item=>[item.id,item.name]));
  return (
      <main id="main-content" className="dashboard-width space-y-4 pt-5 pb-10">
        <AdminTeachersNav active="applications" />
        <h2 className="text-lg font-bold">طلبات تقديم المدرسين</h2>
        <Link href={pendingOnly ? "/admin/teacher-applications" : "/admin/teacher-applications?filter=pending"}
          className="inline-flex min-h-11 items-center text-primary underline">
          {pendingOnly ? "عرض كل الطلبات" : "عرض الطلبات المعلّقة"}
        </Link>
        {(status === "failed" || error) && <p role="alert" className="text-destructive">تعذّر تحميل الطلبات أو حفظ المراجعة.</p>}
        {data?.length ? data.map((application) => <article id={"application-"+application.id} key={application.id} className="soft-card space-y-3 p-5">
          <h2 className="font-bold">{application.full_name}</h2>
          <TeacherApplicationTime createdAt={application.created_at} />
          <p className="text-sm"><bdi>{application.email}</bdi> · <bdi>{application.details?.phone}</bdi></p>
          <p className="text-sm">{application.details?.qualification} · {application.details?.experience} سنوات خبرة</p>
          <p className="whitespace-pre-line text-sm leading-7">{application.details?.bio}</p>
          <p className="whitespace-pre-line text-sm leading-7">{application.details?.approach}</p>
          {typeof application.details?.video === "string" && application.details.video.startsWith("https://") &&
            <a className="inline-flex min-h-11 items-center text-primary underline" href={application.details.video} target="_blank" rel="noopener noreferrer">فيديو الشرح</a>}
          <p>{labels.get(application.subject_id)} · {application.details?.grades?.map((g:string)=>labels.get(g)).join("، ")}</p>
          <IntakeSummary records={records?.data?.filter(row=>row.reference===application.id)??[]} id={application.id} labels={labels} accepted={application.status==="accepted"&&!application.teacher_user_id}/>
          {application.status === "pending" ? <form className="flex gap-2" action={reviewTeacherApplication.bind(null, application.id)}>
            <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground" name="status" value="accepted">قبول مبدئي</button>
            <button className="min-h-11 rounded-lg border px-4" name="status" value="rejected">رفض الطلب</button>
          </form> : application.status === "accepted" && !application.teacher_user_id
            ? records?.error?<p>تعذر التحقق من المستندات.</p>:records?.data?.some(r=>r.reference===application.id&&r.kind==="application")&&!records.data.some(r=>r.reference===application.id&&r.kind==="verified")?null:<Link href={`/admin/teachers?application=${application.id}`} className="inline-flex min-h-11 items-center text-primary underline">استكمال إنشاء حساب المدرس</Link>
            : <p role="status">{application.status === "accepted" ? "تم قبول الطلب وإنشاء حساب المدرس" : "لم يُقبل الطلب"}</p>}
        </article>) : !error && <p className="text-muted-foreground">{pendingOnly ? "مفيش طلبات تقديم قيد المراجعة." : "مفيش طلبات تقديم حتى الآن."}</p>}
      </main>
  );
}
