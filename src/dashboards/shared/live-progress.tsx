import {studentIndicator} from "@/features/reporting/student-indicator";
import {FamilyArchive} from "@/features/reporting/family-archive";
import {FamilyReport} from "@/features/reporting/family-report";
import {LearnerPeriods} from "@/features/reporting/learner-periods";
import { StatementExport } from "@/shared/components/statement-export";
import Link from "next/link";
import {Evaluations} from "@/features/remedial-classes/evaluations";
import { OperationHistory } from "@/features/teachers/operation-history";
import { OperationForm } from "@/features/teachers/operation-form";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { progressPercentage } from "@/features/catalog/lesson-progress";
import { loadEnrollmentLearners } from "@/features/catalog/catalog-data";
import { selectGuardianLearner } from "./guardian-context";
import { LiveGuardianSelection } from "./live-guardian-selection";

type ProgressRole = "student" | "parent";

type ProgressRow = {
  course_id: string;
  course_title: string;
  student_id: string;
  student_name: string;
  completed_lessons: number;
  total_lessons: number;
  last_completed_at: string | null;
};

const activityDate = new Intl.DateTimeFormat("ar-EG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Cairo",
});

export async function LiveProgress({ role, requestedLearner }: {
  role: ProgressRole; requestedLearner?: string | string[];
}) {
  const account = await getAccount();
  if (!account?.roles.includes(role)) redirect("/account");
  const client = await sessionClient();
  const [result, guardians] = await Promise.all([
    client ? client.rpc("read_lesson_progress", { p_portal: role }) : null,
    role === "parent" ? loadEnrollmentLearners(client, account.user.id) : null,
  ]);
  const linked = guardians?.state === "ready" ? guardians.data.filter(l=>l.guardian_access==null||l.guardian_access.includes("reports")) : null;
  const learner = selectGuardianLearner(linked ?? [], requestedLearner);
  const target=role==="student"?account.user.id:learner?.student_id;
  const guardian=account.user.id;
  function exportCheck(...required:string[]) {
    if(role==="student")return undefined;
    const scopes=["reports","exports",...required];
    if(!learner||!scopes.every(scope=>learner.guardian_access==null||learner.guardian_access.includes(scope)))return false;
    return async function verifyExport(){
      "use server";
      const current=await getAccount();
      if(!current?.roles.includes("parent")||current.user.id!==guardian)return false;
      const now=await loadEnrollmentLearners(await sessionClient(),guardian);
      return now.state==="ready"&&now.data.some(l=>l.student_id===target&&scopes.every(scope=>l.guardian_access==null||l.guardian_access.includes(scope)));
    };
  }
  const policy=target?await client?.rpc("student_indicator_policy",{p_student:target}):null;
  const details=target?await client?.rpc("family_learning_report",{p_student:target}):null;
  const periods=target?await client?.rpc("learner_periods",{p_student:target}):null;
  const rows = ((result?.data ?? []) as ProgressRow[]).filter(
    ({ student_id }) => role === "student" ? student_id === account.user.id : student_id === learner?.student_id,
  );

  const indicator=policy?.data?.enabled?studentIndicator(policy.data,result?.error||!result?.data?null:rows,
    Array.isArray(periods?.data)?periods.data:null):null;
  return (
    <main id="main-content" className="dashboard-width space-y-4 py-5">
      <h1 className="text-2xl font-bold">التقارير والتقدم الأكاديمي</h1>
      {policy?.data?.enabled&&<section className="soft-card space-y-2 p-4">
        <h2 className="font-bold">المؤشر الأكاديمي</h2>
        {indicator?<><strong>{indicator.score}%</strong>
          {indicator.needsSupport&&<p>قد يساعدك طلب متابعة من المدرس لوضع خطة للمراجعة.</p>}</>:
          <p>البيانات المتاحة لا تكفي لحساب المؤشر.</p>}
      </section>}
      {target&&(role==="student"||learner?.guardian_access==null||["attendance","assessments"].every(k=>learner.guardian_access?.includes(k)))&&
        <FamilyArchive key={"archive-"+target} student={target} month={new Intl.DateTimeFormat("sv-SE",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit"}).format(new Date())} check={exportCheck("attendance","assessments")}/>}
      {Array.isArray(details?.data?.work)&&<FamilyReport check={exportCheck("assessments")} data={details?.data} key={target}/>}
      {Array.isArray(periods?.data)&&<LearnerPeriods check={exportCheck("attendance")} key={target} data={periods.data}/> }
      {!!result && !result.error && <StatementExport check={exportCheck()} title="تقدم الدروس" columns={["الطالب","المقرر","مكتمل","إجمالي الدروس","آخر إنجاز"]} rows={rows.map(r=>[r.student_name??"",r.course_title,String(r.completed_lessons),String(r.total_lessons),r.last_completed_at?activityDate.format(new Date(r.last_completed_at)):"—"])}/>}
      {role === "parent" && (linked
        ? <LiveGuardianSelection learners={linked} selected={learner} progress />
        : <p role="alert">تعذّر تحميل الطلاب المرتبطين بحسابك.</p>)}
      {role === "parent" && !learner ? null : !result || result.error ? (
        <p role="alert" className="soft-card p-4">تعذّر تحميل تقدّم الدروس حاليًا.</p>
      ) : !rows.length ? (
        <p className="soft-card p-4">لا توجد مقررات نشطة لعرض تقدّم الدروس.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map((row) => {
            const percent = progressPercentage(row.completed_lessons, row.total_lessons);
            return (
              <li key={`${row.course_id}:${row.student_id}`} className="soft-card space-y-2 p-4">
                <h2 className="font-bold">
                  {role === "parent" && learner?.guardian_access != null && !learner.guardian_access.includes("academic") ? row.course_title :
                  <Link href={role === "parent"
                    ? "/parent/courses?student=" + encodeURIComponent(row.student_id) + "#course-" + encodeURIComponent(row.course_id)
                    : "/courses/" + encodeURIComponent(row.course_id) + "/lessons"} className="text-primary underline">
                    {row.course_title}
                  </Link>}
                </h2>
                {role !== "student" && <p>{row.student_name}</p>}
                <p>{percent === null ? "لا توجد دروس منشورة." : `تم إكمال ${row.completed_lessons} من ${row.total_lessons} دروس (${percent}٪).`}</p>
                {row.last_completed_at && (
                  <p className="text-sm text-muted-foreground">آخر إكمال: {activityDate.format(new Date(row.last_completed_at))}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {(role==="student"||learner)&&<Evaluations view="family" student={role==="student"?account.user.id:learner?.student_id}/>}
      {role==="parent"&&learner&&(learner.guardian_access==null||learner.guardian_access.includes("requests"))&&<OperationForm kind="parent_review" resource={learner.student_id} student={learner.student_id}/>}
      {(role==="student"||learner)&&<OperationHistory view="family" student={role==="student"?account.user.id:learner?.student_id}/>}
    </main>
  );
}
