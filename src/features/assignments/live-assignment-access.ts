import "server-only";
import { ownerClient, sessionClient } from "@/lib/supabase/server";

export type AssignmentRole = "admin" | "student" | "parent";
export const cairoDate = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", dateStyle: "short" }).format(new Date());

export async function assignmentScope(
  client: NonNullable<ReturnType<typeof ownerClient>>, role: AssignmentRole, userId: string, selectedLearner?: unknown,
) {
  if (role === "admin") return { ids: null, students: null, error: false };
  if (role !== "student" && role !== "parent") return { ids: [], students: [], error: true };
  let students = role === "student" ? [userId] : [];
  let scopeError = false;
  if (role === "parent") {
    const guardians = await client.from("guardian_links")
      .select("student_id,guardian_access,profiles!guardian_links_student_id_fkey!inner(status)")
      .eq("guardian_id", userId).eq("profiles.status", "active");
    scopeError = !!guardians.error;
    students = [...new Set((guardians.data ?? [])
      .filter(({guardian_access})=>guardian_access==null||guardian_access.includes("assessments"))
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
