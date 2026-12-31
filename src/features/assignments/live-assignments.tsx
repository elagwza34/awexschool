import { redirect } from "next/navigation";
import Link from "next/link";
import { assignmentSelection } from "./assignment-selection";
import { AdminAssignmentCreateDialog } from "./admin-assignment-create-dialog";
import type { HomeworkCase } from "./homework-exception";
import { AdminAssignmentCard } from "./admin-assignment-card";
import { AssignmentNotice } from "./assignment-notice";
import { loadEnrollmentLearners } from "@/features/catalog/catalog-data";
import { selectGuardianLearner } from "@/dashboards/shared/guardian-context";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { assignmentScope, cairoDate, type AssignmentRole } from "./live-assignment-access";

export async function LiveAssignments({ role, searchParams }: {
  role: AssignmentRole; searchParams: Promise<{ message?: string; assignment?: string | string[]; student?: string | string[] }>;
}) {
  const [account, { message, assignment, student }] = await Promise.all([getAccount(), searchParams]);
  const selected = assignmentSelection(assignment);
  const client = ownerClient();
  if (!["admin", "student", "parent"].includes(role) || !client || !account?.roles.some((item) => item === role)) redirect("/account");

  const guardians = role === "parent" ? await loadEnrollmentLearners(await sessionClient(), account.user.id) : null;
  const linked = guardians?.state === "ready" ? guardians.data.filter(l=>l.guardian_access==null||l.guardian_access.includes("assessments")) : null;
  const chosen = selectGuardianLearner(linked ?? [], student);
  const scope = await assignmentScope(client, role, account.user.id, role === "parent" ? chosen?.student_id ?? "" : undefined);
  const learner = role === "parent" ? scope.students?.[0] : undefined;
  if (role === "parent" && (!learner || scope.error)) {
    return <main id="main-content" className="dashboard-width space-y-5 py-5">
      <h1 className="text-2xl font-bold">الواجبات والتكليفات</h1>
      <p role="alert">{!linked || scope.error ? "تعذّر تحميل بيانات الطالب." : "الطالب المحدد غير متاح لهذا الحساب."}</p>
      <Link href="/parent/courses" className="inline-flex min-h-11 items-center text-primary underline">اختيار الطالب</Link>
    </main>;
  }
  const allAssignmentsPath = role === "student" ? "/student/assessments" : `/${role}/assignments`;
  let assignmentQuery = client
    .from("course_assignments")
    .select("id,course_id,group_id,title,instructions,due_on,archived_at,allow_late")
    .order("created_at", { ascending: false })
    .limit(50);
  if (scope.ids?.length) assignmentQuery = assignmentQuery.in("course_id", scope.ids);
  if (selected) assignmentQuery = assignmentQuery.eq("id", selected);
  const [assignmentResult, courseResult] = await Promise.all([
    selected === null || scope.error || scope.ids?.length === 0 ? null : assignmentQuery,
    role === "admin" ? client.from("courses").select("id,title").eq("status", "published").order("title") : null,
  ]);
  const rows = assignmentResult?.data ?? [];
  const restricted = rows.filter(task => task.group_id);
  const enrollment = restricted.length && scope.students?.length === 1
    ? await client.from("group_members").select("group_id,learning_groups!inner(active,course_id)")
      .eq("student_id", scope.students[0]).eq("learning_groups.active", true)
      .in("group_id", restricted.map(task => task.group_id)) : null;
  const assignments = rows.filter(task => {
    if (!task.group_id || role === "admin") return true;
    return !enrollment?.error && enrollment?.data?.some(m => m.group_id === task.group_id &&
      (Array.isArray(m.learning_groups) ? m.learning_groups[0] : m.learning_groups)?.course_id === task.course_id);
  });
  const studentId=role==="student"?account.user.id:role==="parent"?chosen?.student_id:undefined;
  const canRequest=role==="student"|| (role==="parent" && (chosen?.guardian_access==null||chosen.guardian_access.includes("requests")));
  const cases=studentId&&canRequest?await (await sessionClient())?.rpc("homework_exception_list",{p_student:studentId}):null;
  const extensions:HomeworkCase[]=Array.isArray(cases?.data)?cases.data:[];
  const today = cairoDate();
  const ids = assignments.map(({ id }) => id);
  let submissionQuery = client.from("course_assignment_submissions")
    .select("assignment_id,student_id,response,feedback,profiles(display_name)")
    .order("submitted_at", { ascending: false }).limit(200);
  submissionQuery = submissionQuery.in("assignment_id", ids);
  if (scope.students?.length) submissionQuery = submissionQuery.in("student_id", scope.students);
  const canReadSubmissions = (role !== "admin" && Boolean(scope.students?.length));
  const submissionResult = ids.length && canReadSubmissions ? await submissionQuery : null;
  const submissions = submissionResult?.data ?? [];
  const cardSubmissions = role === "parent"
    ? submissions.map((submission) => ({ ...submission, response: "" }))
    : submissions;
  const submittedAssignmentIds = new Set(submissions.map(({ assignment_id }) => assignment_id));
  const visibleAssignments = role !== "admin"
    ? assignments.filter(({ id, archived_at }) => !archived_at || submittedAssignmentIds.has(id))
    : assignments;
  const failed = enrollment?.error || scope.error || assignmentResult?.error || courseResult?.error || submissionResult?.error;

  return <main id="main-content" className="dashboard-width space-y-5 py-5">
    <h1 className="text-2xl font-bold">الاختبارات والواجبات</h1>
    {role==="parent" && chosen && <a className="font-bold text-primary underline" href={"/exams?student="+chosen.student_id}>نتائج الامتحانات</a>}
    {role==="student" && <Link className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 text-white" href="/exams">عرض الاختبارات والنتائج</Link>}
    {selected !== undefined && <Link href={learner ? `${allAssignmentsPath}?student=${encodeURIComponent(learner)}` : allAssignmentsPath}
      className="inline-flex min-h-11 items-center text-primary underline">عرض جميع الواجبات</Link>}
    {learner && <Link className="inline-flex min-h-11 items-center text-primary underline" href={`/parent/courses?student=${encodeURIComponent(learner)}`}>الطالب: {chosen?.profiles.display_name} · تغيير الطالب</Link>}
    {learner && <Link href={`/parent/progress?student=${encodeURIComponent(learner)}`}
        className="inline-flex min-h-11 items-center text-primary underline">تقدّم الطالب</Link>}
    {cases?.error && <p role="alert">تعذر تحميل طلبات التمديد.</p>}
    {failed && <p role="alert" className="soft-card p-4">تعذّر تحميل الواجبات.</p>}
    {message && role !== "student" && <AssignmentNotice message={message} />}
    {courseResult?.data?.length ? (
      <div className="flex justify-end mb-4">
        <AdminAssignmentCreateDialog courses={courseResult.data} />
      </div>
    ) : null}
    <ul className="grid gap-3">
      {visibleAssignments.map((item) => (
        <AdminAssignmentCard
          key={item.id}
          item={item}
          role={role}
          submissions={cardSubmissions}
          today={today}
          requestStudent={canRequest&&item.group_id&&!item.allow_late&&item.due_on?studentId:undefined}
          exceptions={extensions.filter(row=>row.task===item.id)}
        />
      ))}
      {!visibleAssignments.length && !failed && <li className="soft-card p-5"><p role="status">{selected !== undefined ? "الواجب المحدد غير متاح. اختر «عرض جميع الواجبات» لمراجعة القائمة." : "لا توجد واجبات متاحة حاليًا."}</p></li>}
    </ul>
  </main>;
}
