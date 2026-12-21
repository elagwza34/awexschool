import { subjectFields } from "@/features/structure/subject-catalog";
import {IntakeSummary} from "@/features/teachers/intake-panels";
import { pendingApplications } from "@/features/teachers/pending-applications";
import Link from "next/link";
import { TeacherApplicationTime } from "@/features/teachers/teacher-application-time";
import { redirect } from "next/navigation";
import { getAccount, ownerClient } from "@/lib/supabase/server";
import { reviewTeacherApplication } from "@/features/teachers/application-actions";

export async function TeacherApplications({ searchParams }: { searchParams: Promise<{ status?: string; filter?: string; application?: string; page?: string }> }) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((role) => role === "owner" || role === "admin")) redirect("/account");
  const { status, filter, application: selected, page } = await searchParams;
  const current = /^[1-9]\d{0,3}$/.test(page ?? "") ? Number(page) : 1;
  const start = (current - 1) * 25;
  const focus = selected && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(selected);
  const filters = { all: "كل الطلبات", pending: "قيد المراجعة", accepted: "المقبولة", rejected: "المرفوضة" };
  const state = filter && Object.hasOwn(filters, filter) ? filter : "all";
  const url = "/admin/people?tab=teacher&view=applications&filter=";
  const query = client.from("teacher_applications").select("id, full_name, email, subject_id, details, status, teacher_user_id, created_at")
    .order("created_at", { ascending: false }).order("id").range(start, start + 25);
  const pending = !focus && state === "pending" ? await pendingApplications(client) : null;
  const pageIds = pending?.ids.slice(start, start + 25);
  const { data: rows, error } = pageIds
    ? pageIds.length ? await query.in("id", pageIds).range(0, 24) : {data: [], error: pending?.error}
    : await (focus ? query.eq("id", selected) : state === "all" ? query : query.eq("status", state));
  const data = rows?.slice(0, 25);
  const [records,subjects,grades]=await Promise.all([
    data?.length?client.from("teacher_intake_records").select("kind,reference,details,created_at").in("reference",data.map(a=>a.id)).in("kind",["application","identity","verified","review"]):null,
    client.from("subjects").select(subjectFields),client.from("grades").select("id,name")
  ]);
  const labels=new Map<string,string>([...(subjects.data??[]),...(grades.data??[])].map(item=>[item.id,item.name]));
  return (
      <section className="space-y-4">
        <h2 className="text-lg font-bold">طلبات تقديم المدرسين</h2>
        <nav aria-label="حالة الطلب" className="flex flex-wrap gap-2">
          {Object.entries(filters).map(([key, label]) => <Link key={key} href={url + key}
            aria-current={!focus && key === state ? "page" : undefined}
            className="rounded-lg border px-4 py-2 text-sm aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground">{label}</Link>)}
        </nav>
        {records?.error && <p role="alert">تعذر تحميل المستندات.</p>}
        {(status === "failed" || error) && <p role="alert" className="text-destructive">تعذّر تحميل الطلبات أو حفظ المراجعة.</p>}
        {data?.length ? data.map((application) => <article id={"application-"+application.id} key={application.id} className="soft-card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">{application.full_name}</h3>
            <span className="rounded-full bg-secondary px-3 py-1 text-sm">{application.status === "pending" ? "قيد المراجعة" :
              application.status === "rejected" ? "مرفوض" : application.teacher_user_id ? "الحساب مفعّل" :
              records?.data?.some(row=>row.reference===application.id && row.kind==="verified") ? "تم التوثيق · بانتظار التفعيل" :
              records?.data?.some(row=>row.reference===application.id && row.kind==="identity") ? "المستندات قيد المراجعة" : "قبول مبدئي"}</span>
          </div>
          <TeacherApplicationTime createdAt={application.created_at} />
          <p className="text-sm"><bdi>{application.email}</bdi> · <bdi>{application.details?.phone}</bdi></p>
          <p className="text-sm">{application.details?.qualification} · {application.details?.experience} سنوات خبرة</p>
          <p className="whitespace-pre-line text-sm leading-7">{application.details?.bio}</p>
          <p className="whitespace-pre-line text-sm leading-7">{application.details?.approach}</p>
          {typeof application.details?.video === "string" && application.details.video.startsWith("https://") &&
            <a className="inline-flex min-h-11 items-center text-primary underline" href={application.details.video} target="_blank" rel="noopener noreferrer">فيديو الشرح</a>}
          <p>{labels.get(application.subject_id)} · {application.details?.grades?.map((g:string)=>labels.get(g)).join("، ")}</p>
          <IntakeSummary records={records?.data?.filter(row=>row.reference===application.id)??[]} id={application.id} labels={labels}
            subject={subjects.data?.find(item=>item.id===application.subject_id)}
            requested={application.details?.grades ?? []} applicant={!!application.details?.verified_applicant} accepted={application.status==="accepted"&&!application.teacher_user_id}/>
          {application.status === "pending" ? <form className="flex gap-2" action={reviewTeacherApplication.bind(null, application.id)}>
            <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground" name="status" value="accepted">قبول مبدئي</button>
            <button className="min-h-11 rounded-lg border px-4" name="status" value="rejected">رفض الطلب</button>
          </form> : application.status === "accepted" && !application.teacher_user_id
            ? records?.error?<p>تعذر التحقق من المستندات.</p>:records?.data?.some(r=>r.reference===application.id&&r.kind==="application")?null:<Link href={`/admin/people?tab=teacher&application=${application.id}`} className="inline-flex min-h-11 items-center text-primary underline">استكمال إنشاء حساب المدرس</Link>
            : <p role="status">{application.status === "accepted" ? "تم قبول الطلب وتفعيل حساب المدرس" : "لم يُقبل الطلب"}</p>}
        </article>) : !error && <p className="text-muted-foreground">{state === "pending" ? "مفيش طلبات تقديم قيد المراجعة." : "مفيش طلبات تقديم حتى الآن."}</p>}
        <div className="flex gap-4 text-primary">
          {current > 1 && <Link href={url + state + "&page=" + (current - 1)}>السابق</Link>}
          {(pending ? pending.ids.length > start + 25 : rows && rows.length > 25) && <Link href={url + state + "&page=" + (current + 1)}>التالي</Link>}
        </div>
      </section>
  );
}
