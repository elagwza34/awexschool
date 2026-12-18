import { redirect } from "next/navigation";
import { AuthSubmit } from "@/features/auth/form-controls";
import Link from "next/link";
import { assignmentSelection } from "./assignment-selection";
import { AdminAssignmentCreateDialog } from "./admin-assignment-create-dialog";
import { AdminAssignmentCard } from "./admin-assignment-card";
import { AssignmentNotice } from "./assignment-notice";
import { loadEnrollmentLearners } from "@/features/catalog/catalog-data";
import { selectGuardianLearner } from "@/dashboards/shared/guardian-context";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { assignmentScope, cairoDate, type AssignmentRole } from "./live-assignment-access";
import { reviewPortalAssignment } from "./live-assignment-actions";

export async function LiveAssignments({ role, reviews = false, searchParams }: {
  role: AssignmentRole; reviews?: boolean; searchParams: Promise<{ message?: string; assignment?: string | string[]; student?: string | string[] }>;
}) {
  const [account, { message, assignment, student }] = await Promise.all([getAccount(), searchParams]);
  const selected = assignmentSelection(assignment);
  const client = ownerClient();
  if (!client || !account?.roles.some((item) => item === role || (role === "admin" && item === "owner"))) redirect("/account");

  const guardians = role === "parent" ? await loadEnrollmentLearners(await sessionClient(), account.user.id) : null;
  const linked = guardians?.state === "ready" ? guardians.data : null;
  const chosen = selectGuardianLearner(linked ?? [], student);
  const scope = await assignmentScope(client, role, account.user.id, role === "parent" ? chosen?.student_id ?? "" : undefined, reviews);
  const learner = role === "parent" ? scope.students?.[0] : undefined;
  if (role === "parent" && (!learner || scope.error)) {
    return <main id="main-content" className="dashboard-width space-y-5 py-5">
      <h1 className="text-2xl font-bold">الواجبات والتكليفات</h1>
      <p role="alert">{!linked || scope.error ? "تعذّر تحميل بيانات الطالب." : "الطالب المحدد غير متاح لهذا الحساب."}</p>
      <Link href="/parent/courses" className="inline-flex min-h-11 items-center text-primary underline">اختيار الطالب</Link>
    </main>;
  }
  const allAssignmentsPath = reviews ? "/teacher/reviews" : `/${role}/assignments`;
  let assignmentQuery = client
    .from("course_assignments")
    .select("id,course_id,group_id,author_id,title,instructions,due_on,archived_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (scope.ids?.length) assignmentQuery = assignmentQuery.in("course_id", scope.ids);
  if (selected) assignmentQuery = assignmentQuery.eq("id", selected);
  const [assignmentResult, courseResult] = await Promise.all([
    selected === null || scope.error || scope.ids?.length === 0 ? null : assignmentQuery,
    !reviews
      ? role === "teacher"
        ? { data: scope.groups?.map(group => ({ id: group.id, title: group.name })), error: scope.error }
        : role === "admin"
          ? client.from("courses").select("id,title").eq("status", "published").order("title")
          : null
      : null,
  ]);
  const rows = assignmentResult?.data ?? [];
  const restricted = rows.filter(task => task.group_id);
  const enrollment = restricted.length && scope.students?.length === 1
    ? await client.from("group_members").select("group_id,learning_groups!inner(active,course_id)")
      .eq("student_id", scope.students[0]).eq("learning_groups.active", true)
      .in("group_id", restricted.map(task => task.group_id)) : null;
  const assignments = rows.filter(task => {
    if (!task.group_id || role === "admin") return true;
    if (role === "teacher") return scope.groups?.some(g => g.id === task.group_id && g.course_id === task.course_id);
    return !enrollment?.error && enrollment?.data?.some(m => m.group_id === task.group_id &&
      (Array.isArray(m.learning_groups) ? m.learning_groups[0] : m.learning_groups)?.course_id === task.course_id);
  });
  const today = cairoDate();
  const ids = assignments.map(({ id }) => id);
  let submissionQuery = client.from("course_assignment_submissions")
    .select("assignment_id,student_id,response,feedback,profiles(display_name)")
    .order("submitted_at", { ascending: false }).limit(200);
  const teacherReview = role === "teacher" && reviews;
  const filter = teacherReview ? scope.submissionFilter?.(assignments) : "";
  if (filter) submissionQuery = submissionQuery.or(filter);
  else submissionQuery = submissionQuery.in("assignment_id", ids);
  if (scope.students?.length) submissionQuery = submissionQuery.in("student_id", scope.students);
  const canReadSubmissions = reviews || role === "student" || (role === "parent" && Boolean(scope.students?.length));
  const submissionResult = ids.length && canReadSubmissions && (!teacherReview || filter) ? await submissionQuery : null;
  const submissions = (submissionResult?.data ?? []).filter(row => {
    if (!teacherReview) return true;
    const task = assignments.find(item => item.id === row.assignment_id);
    return task && scope.canReview?.(task.course_id, row.student_id, task.group_id);
  });
  const cardSubmissions = role === "parent"
    ? submissions.map((submission) => ({ ...submission, response: "" }))
    : submissions;
  const submittedAssignmentIds = new Set(submissions.map(({ assignment_id }) => assignment_id));
  const visibleAssignments = role === "student" || role === "parent"
    ? assignments.filter(({ id, archived_at }) => !archived_at || submittedAssignmentIds.has(id))
    : assignments;
  const failed = enrollment?.error || scope.error || assignmentResult?.error || courseResult?.error || submissionResult?.error;

  return <main id="main-content" className="dashboard-width space-y-5 py-5">
    <h1 className="text-2xl font-bold">{reviews ? "أعمال للمراجعة" : "الواجبات والتكليفات"}</h1>
    {role === "teacher" && <nav aria-label="التقييمات" className="flex flex-wrap gap-4 text-primary underline">
      <Link className="py-3" href="/teacher/assignments">الواجبات</Link>
      <Link className="py-3" href="/teacher/reviews">أعمال للمراجعة</Link>
      <Link className="py-3" href="/exam-management">الاختبارات والتصحيح</Link>
    </nav>}
    {selected !== undefined && <Link href={learner ? `${allAssignmentsPath}?student=${encodeURIComponent(learner)}` : allAssignmentsPath}
      className="inline-flex min-h-11 items-center text-primary underline">عرض جميع الواجبات</Link>}
    {learner && <Link className="inline-flex min-h-11 items-center text-primary underline" href={`/parent/courses?student=${encodeURIComponent(learner)}`}>الطالب: {chosen?.profiles.display_name} · تغيير الطالب</Link>}
    {learner && <Link href={`/parent/progress?student=${encodeURIComponent(learner)}`}
        className="inline-flex min-h-11 items-center text-primary underline">تقدّم الطالب</Link>}
    {failed && <p role="alert" className="soft-card p-4">تعذّر تحميل الواجبات.</p>}
    {message && <AssignmentNotice message={message} />}
    {courseResult?.data?.length ? (
      <div className="flex justify-end mb-4">
        <AdminAssignmentCreateDialog courses={courseResult.data} groups={role === "teacher"} />
      </div>
    ) : null}
    {reviews ? <section className="grid gap-3">
      {submissions.length ? submissions.map((submission) => {
        const student = submission.profiles as unknown as { display_name: string } | null;
        return <article key={`${submission.assignment_id}-${submission.student_id}`} className="soft-card space-y-3 p-5">
          <h2 className="font-bold">{assignments.find(({ id }) => id === submission.assignment_id)?.title}</h2>
          {student?.display_name && <p className="text-sm text-muted-foreground">{student.display_name}</p>}
          <p className="whitespace-pre-line break-words">{submission.response}</p>
          <form action={reviewPortalAssignment.bind(null, submission.assignment_id, submission.student_id)} className="grid gap-3">
            {selected && <input type="hidden" name="selection" value={selected} />}
            <label className="grid gap-2 text-sm font-semibold">ملاحظات المراجعة
              <textarea className="field min-h-24 py-2" name="feedback" defaultValue={submission.feedback ?? ""} maxLength={5000} required />
            </label>
            <AuthSubmit>حفظ المراجعة</AuthSubmit>
          </form>
        </article>;
      }) : !failed && <p className="soft-card p-5">لسه مفيش تسليمات للمراجعة.</p>}
    </section> : (
      <ul className="grid gap-3">
        {visibleAssignments.map((item) => (
          <AdminAssignmentCard
            key={item.id}
            item={item}
            role={role === "teacher" && item.author_id !== account.user.id ? "reader" : role}
            submissions={cardSubmissions}
            today={today}
          />
        ))}
        {!visibleAssignments.length && !failed && <li className="soft-card p-5">لسه مفيش واجبات متاحة.</li>}
      </ul>
    )}
  </main>;
}
