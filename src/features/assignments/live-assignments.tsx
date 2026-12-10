import { redirect } from "next/navigation";
import { AuthSubmit } from "@/features/auth/form-controls";
import Link from "next/link";
import { assignmentSelection } from "./assignment-selection";
import { AdminAssignmentCreateDialog } from "./admin-assignment-create-dialog";
import { AdminAssignmentCard } from "./admin-assignment-card";
import { AssignmentNotice } from "./assignment-notice";
import { getAccount, ownerClient } from "@/lib/supabase/server";
import { assignmentScope, cairoDate, type AssignmentRole } from "./live-assignment-access";
import { reviewPortalAssignment } from "./live-assignment-actions";

export async function LiveAssignments({ role, reviews = false, searchParams }: {
  role: AssignmentRole; reviews?: boolean; searchParams: Promise<{ message?: string; assignment?: string | string[]; student?: string | string[] }>;
}) {
  const [account, { message, assignment, student }] = await Promise.all([getAccount(), searchParams]);
  const selected = assignmentSelection(assignment);
  const client = ownerClient();
  if (!client || !account?.roles.some((item) => item === role || (role === "admin" && item === "owner"))) redirect("/account");

  const scope = await assignmentScope(client, role, account.user.id, student);
  const learner = role === "parent" && student !== undefined ? scope.students?.[0] : undefined;
  const allAssignmentsPath = reviews ? "/teacher/reviews" : `/${role}/assignments`;
  let assignmentQuery = client
    .from("course_assignments")
    .select("id,course_id,title,instructions,due_on,archived_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (scope.ids?.length) assignmentQuery = assignmentQuery.in("course_id", scope.ids);
  if (selected) assignmentQuery = assignmentQuery.eq("id", selected);
  const [assignmentResult, courseResult] = await Promise.all([
    selected === null || scope.error || scope.ids?.length === 0 ? null : assignmentQuery,
    !reviews
      ? role === "teacher"
        ? scope.ids?.length
          ? client.from("courses").select("id,title").in("id", scope.ids).eq("status", "published").order("title")
          : null
        : role === "admin"
          ? client.from("courses").select("id,title").eq("status", "published").order("title")
          : null
      : null,
  ]);
  const assignments = assignmentResult?.data ?? [];
  const today = cairoDate();
  const ids = assignments.map(({ id }) => id);
  let submissionQuery = client.from("course_assignment_submissions")
    .select("assignment_id,student_id,response,feedback,profiles(display_name)").in("assignment_id", ids)
    .order("submitted_at", { ascending: false }).limit(200);
  if (scope.students?.length) submissionQuery = submissionQuery.in("student_id", scope.students);
  const canReadSubmissions = reviews || role === "student" || (role === "parent" && Boolean(scope.students?.length));
  const submissionResult = ids.length && canReadSubmissions ? await submissionQuery : null;
  const submissions = submissionResult?.data ?? [];
  const cardSubmissions = role === "parent"
    ? submissions.map((submission) => ({ ...submission, response: "" }))
    : submissions;
  const submittedAssignmentIds = new Set(submissions.map(({ assignment_id }) => assignment_id));
  const visibleAssignments = role === "student" || role === "parent"
    ? assignments.filter(({ id, archived_at }) => !archived_at || submittedAssignmentIds.has(id))
    : assignments;
  const failed = scope.error || assignmentResult?.error || courseResult?.error || submissionResult?.error;

  return <main id="main-content" className="dashboard-width space-y-5 py-5">
    <h1 className="text-2xl font-bold">{reviews ? "أعمال للمراجعة" : "الواجبات والتكليفات"}</h1>
    {selected !== undefined && <Link href={learner ? `${allAssignmentsPath}?student=${encodeURIComponent(learner)}` : allAssignmentsPath}
      className="inline-flex min-h-11 items-center text-primary underline">عرض جميع الواجبات</Link>}
    {learner && <Link href={`/parent/progress?student=${encodeURIComponent(learner)}`}
        className="inline-flex min-h-11 items-center text-primary underline">تقدّم الطالب</Link>}
    {failed && <p role="alert" className="soft-card p-4">تعذّر تحميل الواجبات.</p>}
    {message && <AssignmentNotice message={message} />}
    {courseResult?.data?.length ? (
      <div className="flex justify-end mb-4">
        <AdminAssignmentCreateDialog courses={courseResult.data} />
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
            role={role}
            submissions={cardSubmissions}
            today={today}
          />
        ))}
        {!visibleAssignments.length && !failed && <li className="soft-card p-5">لسه مفيش واجبات متاحة.</li>}
      </ul>
    )}
  </main>;
}
