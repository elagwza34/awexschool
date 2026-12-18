import "server-only";
import { ownerClient, sessionClient } from "@/lib/supabase/server";

export type AssignmentRole = "admin" | "teacher" | "student" | "parent";
export const cairoDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", dateStyle: "short" }).format(new Date());

export async function assignmentScope(
  client: NonNullable<ReturnType<typeof ownerClient>>, role: AssignmentRole, userId: string, selectedLearner?: unknown, review = false,
) {
  if (role === "admin") return { ids: null, students: null, error: false };
  if (role === "teacher") {
    const groups = await client.from("learning_groups").select("id,name,course_id,courses!inner(status)")
      .eq("teacher_id", userId).eq("active", true).eq("courses.status", "published");
    const assigned = groups.data ?? [];
    const ids = [...new Set(assigned.map(group => group.course_id))];
    const memberships = review && !groups.error && ids.length ? await client.from("group_members")
      .select("group_id,student_id,learning_groups!inner(course_id),profiles!inner(status,account_roles!inner(role_code))")
      .eq("learning_groups.teacher_id", userId).eq("learning_groups.active", true)
      .eq("profiles.status", "active").eq("profiles.account_roles.role_code", "student")
      .in("learning_groups.course_id", ids) : null;
    const error = !!(groups.error || memberships?.error);
    const members = new Map<string, Set<string>>();
    for (const row of memberships?.data ?? []) {
      const course = (Array.isArray(row.learning_groups) ? row.learning_groups[0] : row.learning_groups)?.course_id;
      if (!course || !assigned.some(group => group.id === row.group_id && group.course_id === course)) continue;
      for (const key of [course, course + "/" + row.group_id]) {
        const students = members.get(key) ?? new Set<string>();
        students.add(row.student_id);
        members.set(key, students);
      }
    }
    function canReview(course: string, student: string, group?: string | null) {
      return review && !error && members.get(group ? course + "/" + group : course)?.has(student) === true;
    }
    function submissionFilter(assignments: { id: string; course_id: string; group_id?: string | null }[]) {
      if (!review || error) return "";
      const filters: string[] = [];
      for (const [key, students] of members) {
        const tasks = assignments.filter(task =>
          (task.group_id ? task.course_id + "/" + task.group_id : task.course_id) === key).map(task => task.id);
        if (tasks.length) filters.push("and(assignment_id.in.(" + tasks.join(",") + "),student_id.in.(" + [...students].join(",") + "))");
      }
      return filters.join(",");
    }
    return { ids, groups: assigned, students: null, error, canReview, submissionFilter };
  }
  let students = role === "student" ? [userId] : [];
  let scopeError = false;
  if (role === "parent") {
    const guardians = await client.from("guardian_links")
      .select("student_id,profiles!guardian_links_student_id_fkey!inner(status)")
      .eq("guardian_id", userId).eq("profiles.status", "active");
    scopeError = !!guardians.error;
    students = [...new Set((guardians.data ?? [])
      .filter(({ profiles }) => (Array.isArray(profiles) ? profiles[0] : profiles)?.status === "active")
      .map(({ student_id }) => student_id))];
    if (students.length) {
      const roles = await client.from("account_roles").select("user_id")
        .in("user_id", students).eq("role_code", "student");
      scopeError = scopeError || !!roles.error;
      const currentStudents = new Set((roles.data ?? []).map(({ user_id }) => user_id));
      students = students.filter((studentId) => currentStudents.has(studentId));
    }
    if (selectedLearner !== undefined) students = students.filter((studentId) => studentId === selectedLearner);
  }
  const result = students.length ? await client.from("course_enrollments")
    .select("course_id,courses!inner(status)").in("student_id", students)
    .eq("status", "active").eq("courses.status", "published") : null;
  const ids = [...new Set(result?.data?.map(({ course_id }) => course_id) ?? [])];
  const actor = await sessionClient();
  if (!actor) return { ids: [], students, error: true };
  const access = await Promise.all(ids.map((course) => actor.rpc("finance_learning_access", { p_course: course })));
  return { ids: ids.filter((_, index) => access[index].data === true), students,
    error: scopeError || !!result?.error || access.some((row) => !!row.error) };
}
