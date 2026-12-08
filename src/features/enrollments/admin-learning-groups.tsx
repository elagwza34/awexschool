import { redirect } from "next/navigation";
import { getAccount, ownerClient } from "@/lib/supabase/server";
import { AdminGroupsManager } from "./admin-groups-manager";
import type { EditableGroup, StudentOption } from "./live-group-editor";

type GroupRow = EditableGroup & {
  courses: { title: string } | null;
  teacher_profiles: { full_name: string } | null;
  group_members: { student_id: string }[];
  group_join_requests: { student_id: string; status: string; expires_at: string }[];
};

export async function loadGroupManagement(client: NonNullable<ReturnType<typeof ownerClient>>, filters: {
  groupId?: string; namePattern?: string; active?: boolean; start?: number; end?: number;
} = {}) {
  let readGroups = client.from("learning_groups")
    .select("id,name,course_id,teacher_id,capacity,fee_minor,weekday,starts_at_local,active,courses(title),teacher_profiles(full_name),group_members(student_id),group_join_requests(student_id,status,expires_at)")
    .in("group_join_requests.status", ["reserved", "paid"])
    .order("name").order("id");
  if (filters.groupId) readGroups = readGroups.eq("id", filters.groupId);
  if (filters.namePattern) readGroups = readGroups.ilike("name", filters.namePattern);
  if (filters.active) readGroups = readGroups.eq("active", true);
  if (filters.start !== undefined && filters.end !== undefined) readGroups = readGroups.range(filters.start, filters.end);
  const [groups, courses, teachers, students, enrollments] = await Promise.all([
    readGroups.overrideTypes<GroupRow[], { merge: false }>(),
    client.from("courses").select("id,title").eq("status", "published").order("title"),
    client.from("profiles").select("user_id,account_roles!inner(role_code),teacher_profiles!inner(full_name)")
      .eq("status", "active").eq("account_roles.role_code", "teacher")
      .overrideTypes<{ user_id: string; teacher_profiles: { full_name: string } }[], { merge: false }>(),
    client.from("profiles").select("user_id,display_name,account_roles!inner(role_code)")
      .eq("status", "active").eq("account_roles.role_code", "student").order("display_name"),
    client.from("course_enrollments").select("course_id,student_id,requester_id").eq("status", "active")
      .overrideTypes<{ course_id: string; student_id: string | null; requester_id: string }[], { merge: false }>(),
  ]);
  const enrollmentCourses = new Map<string, Set<string>>();
  for (const enrollment of enrollments.data ?? []) {
    const studentId = enrollment.student_id ?? enrollment.requester_id;
    const courseIds = enrollmentCourses.get(studentId) ?? new Set<string>();
    courseIds.add(enrollment.course_id);
    enrollmentCourses.set(studentId, courseIds);
  }
  const studentOptions: StudentOption[] = (students.data ?? [])
    .map(({ user_id, display_name }) => ({
      id: user_id,
      name: display_name,
      courseIds: [...(enrollmentCourses.get(user_id) ?? [])],
    }))
    .filter(({ courseIds }) => courseIds.length > 0);
  if (groups.error || courses.error || teachers.error || students.error || enrollments.error) return null;
  const now = Date.now();
  return {
    rows: groups.data.map(({ courses, teacher_profiles, group_members, group_join_requests, ...group }) => {
      const members = new Set(group_members.map(({ student_id }) => student_id));
      const held = new Set(group_join_requests.filter(({ student_id, status, expires_at }) =>
        !members.has(student_id) && (status === "paid" || expires_at === "infinity" || Date.parse(expires_at) > now)
      ).map(({ student_id }) => student_id));
      return {
        ...group, course_title: courses?.title ?? "", teacher_name: teacher_profiles?.full_name ?? "",
        member_ids: [...members], held_seats: held.size,
      };
    }),
    courses: courses.data.map(({ id, title }) => ({ id, name: title })),
    teachers: teachers.data.map(({ user_id, teacher_profiles }) => ({ id: user_id, name: teacher_profiles.full_name }))
      .sort((a, b) => a.name.localeCompare(b.name, "ar")),
    students: studentOptions,
  };
}

export async function AdminLearningGroups({ searchParams }: { searchParams: Promise<{ group?: string; saved?: string; message?: string }> }) {
  const account = await getAccount();
  const client = ownerClient();
  if (!client || !account?.roles.some((role) => role === "admin" || role === "owner")) redirect("/account");
  const { group, saved, message } = await searchParams;
  const data = await loadGroupManagement(client);
  return (
    <section aria-labelledby="learning-groups-title" className="space-y-4">
      <h1 id="learning-groups-title" className="text-2xl font-bold">إدارة المجموعات الدراسية</h1>
      {message === "deleted" && <p role="status" className="text-sm font-semibold text-primary">تم حذف المجموعة.</p>}
      {data ? <AdminGroupsManager key={group ?? saved ?? message} {...data} selectedGroup={group} saved={saved} redirectTo="/admin/group-requests" />
        : <p role="alert" className="text-destructive">تعذّر تحميل بيانات المجموعات.</p>}
    </section>
  );
}
