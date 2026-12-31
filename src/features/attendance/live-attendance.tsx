import { FilterForm } from "@/shared/components/ui/responsive-filters";
import Link from "next/link";
import { OperationForm } from "@/features/teachers/operation-form";
import { redirect } from "next/navigation";
import {
  getAccount,
  sessionClient,
} from "@/lib/supabase/server";

import { loadAttendanceData, type AttendanceRole } from "./attendance-data.ts";

const statuses: Record<string, string> = {
  pending: "قيد المراجعة",
  present: "حاضر",
  absent: "غائب",
  late: "متأخر",
  excused: "غياب بعذر معتمد",
};

const date = new Intl.DateTimeFormat("ar-EG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Cairo",
});

const labelFor = (status?: string) =>
  statuses[status ?? ""] ?? "غير مسجل";

function attendanceError() {
  return (
    <p role="alert" className="soft-card p-4">
      تعذّر تحميل الحضور. برجاء المحاولة مرة أخرى.
    </p>
  );
}

export async function LiveAttendance({
  role,
  searchParams,
}: {
  role: Extract<AttendanceRole, "parent">;
  searchParams: Promise<{
    from?: string; until?: string; page?: string;
    session?: string;
    student?: string | string[];
    message?: string;
  }>;
}) {
  const [account, params] = await Promise.all([
    getAccount(),
    searchParams,
  ]);

  if (role !== "parent" || !account?.roles.includes(role)) {
    redirect("/account");
  }

  const client = await sessionClient();
  const data = client
    ? await loadAttendanceData(client, {
        role,
        userId: account.user.id,
        sessionId: params.session,from:params.from,until:params.until,page:params.page,
        requestedLearner: params.student,
      }).catch(() => ({ state: "error" as const }))
    : { state: "error" as const };

  let body;
  if (data.state === "error") {
    body = attendanceError();
  } else if (data.state === "unavailable") {
    body = <p className="soft-card p-4" role="alert">الطالب المحدد غير متاح لهذا الحساب.</p>;
  } else if (data.state === "empty") {
    body = (
      <p className="soft-card p-4">
        لا توجد سجلات حضور متاحة حاليًا.
      </p>
    );
  } else {
    body = (
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.records.map((item) => {
          const { class_sessions: session, profiles: profile } = item;

          return (
            <li
              key={`${item.session_id}-${item.student_id}`}
              className="soft-card space-y-2 p-4"
            >
              <h2 className="font-bold">
                {session?.title ?? "حصة دراسية"}
              </h2>

              {role === "parent" && (
                <p className="text-sm">
                  {profile?.display_name ?? "طالب"}
                </p>
              )}

              <p className="text-sm font-semibold">
                {labelFor(item.status)}
              </p>
              {item.remedial!==undefined&&<p>{item.remedial?"تقوية":"مجموعة"} · المدة المطلوبة {item.required_seconds==null?"غير متاحة":item.required_seconds+" ثانية"} · الحضور الموثق {item.attended_seconds==null?"غير متاح":item.attended_seconds+" ثانية"}</p>}
              {item.status==="absent"&&<OperationForm kind="excuse" student={item.student_id} resource={item.session_id}/>}

              {session && (
                <p className="text-sm text-muted-foreground">
                  {date.format(
                    new Date(session.starts_at)
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  const page=Number(params.page??1);
  const summary=data.state==="ready"?data.summary??[]:[];
  const total=summary.reduce((count,row)=>count+row.eligible,0);
  function href(n:number,student=params.student){
    const query=new URLSearchParams({page:String(n)});
    if(typeof student==="string")query.set("student",student);
    for(const name of ["from","until","session"] as const)if(params[name])query.set(name,params[name]);
    return "/parent/attendance?"+query;
  }
  return (
    <main
      id="main-content"
      className="dashboard-width space-y-4 py-5"
    >
      <h1 className="text-2xl font-bold">
        الحضور والغياب
      </h1>

      {role === "parent" && params.student !== undefined && (
        <Link className="inline-flex min-h-11 items-center text-primary underline" href="/parent/attendance">حضور كل الأبناء</Link>
      )}
      {typeof params.student==="string"&&"records" in data&&
        <Link className="inline-flex min-h-11 items-center text-primary underline" href={"/parent/progress?student="+encodeURIComponent(params.student)}>تقارير الحضور والتصدير</Link>}
      <FilterForm keys={["from","until"]} method="get" className="soft-card flex flex-wrap items-end gap-3 p-4">
        {typeof params.student==="string"&&<input type="hidden" name="student" value={params.student}/>}
        {params.session&&<input type="hidden" name="session" value={params.session}/>}
        <label>من تاريخ<input type="date" className="field" name="from" defaultValue={params.from}/></label>
        <label>حتى تاريخ<input type="date" className="field" name="until" defaultValue={params.until}/></label>
        <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">عرض الفترة</button>
      </FilterForm>
      {summary.map(row=>{
        const attended=row.present+row.late;
        const denominator=attended+row.absent;
        const decided=denominator+row.excused;
        return <section key={row.student_id} className="soft-card space-y-2 p-4">
          <Link className="font-bold underline" href={href(1,row.student_id)}>{row.display_name}</Link>
          <p>نسبة الحضور {decided<row.eligible?"المؤقتة":""} · {denominator?Math.round(100*attended/denominator)+"٪":"غير متاحة"}</p>
          <p>اكتمال السجل · {row.eligible?Math.round(100*decided/row.eligible)+"٪":"غير متاح"} · قيد المراجعة {row.eligible-decided}</p>
          <p>حاضر {row.present} · متأخر {row.late} · غائب {row.absent} · بعذر {row.excused}</p>
        </section>;
      })}
      {data.state==="ready"&&!data.records.length&&<p>لا توجد حصص في الصفحة المحددة.</p>}
      {body}
      {data.state==="ready"&&(total>50||page>1)&&<nav aria-label="صفحات الحضور" className="flex gap-4">
        {page>1&&<Link className="underline" href={href(page-1)}>السابق</Link>}
        <span>صفحة {page}</span>
        {page*50<total&&<Link className="underline" href={href(page+1)}>التالي</Link>}
      </nav>}
    </main>
  );
}
