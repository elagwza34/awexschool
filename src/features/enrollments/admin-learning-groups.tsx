import { redirect } from "next/navigation";
import { getAccount, ownerClient } from "@/lib/supabase/server";
import { AdminGroupsManager } from "./admin-groups-manager";
import type { EditableGroup, StudentOption } from "./live-group-editor";

type GroupRow = EditableGroup & {
  courses: { title: string } | null;
  group_members: { student_id: string }[];
  group_join_requests: { student_id: string; status: string; expires_at: string }[];
};

export async function loadGroupManagement(client: NonNullable<ReturnType<typeof ownerClient>>, filters: {
  listOnly?:boolean; groupId?: string; namePattern?: string; active?: boolean; inactive?: boolean; ascending?:boolean; start?: number; end?: number;
} = {}) {
  let readGroups = client.from("learning_groups")
    .select("id,name,course_id,capacity,fee_minor,weekday,starts_at_local,active,courses(title),group_members(student_id),group_join_requests(student_id,status,expires_at)",{count:"exact"})
    .in("group_join_requests.status", ["reserved", "paid"])
    .order("name",{ascending:filters.ascending??true}).order("id");
  if (filters.groupId) readGroups = readGroups.eq("id", filters.groupId);
  if (filters.namePattern) readGroups = readGroups.ilike("name", filters.namePattern);
  if(filters.inactive)readGroups=readGroups.eq("active",false);
  if (filters.active) readGroups = readGroups.eq("active", true);
  if (filters.start !== undefined && filters.end !== undefined) readGroups = readGroups.range(filters.start, filters.end);
  const [groups, courses, students, enrollments] = await Promise.all([
    readGroups.overrideTypes<GroupRow[], { merge: false }>(),
    filters.listOnly?{data:[],error:null}:client.from("courses").select("id,title").eq("status", "published").order("title"),
    filters.listOnly?{data:[],error:null}:client.from("profiles").select("user_id,display_name,account_roles!inner(role_code)")
      .eq("status", "active").eq("account_roles.role_code", "student").order("display_name"),
    filters.listOnly?{data:[],error:null}:client.from("course_enrollments").select("course_id,student_id,requester_id").eq("status", "active")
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
  if (groups.error || courses.error || students.error || enrollments.error) return null;
  const now = Date.now();
  return {
    total:groups.count??null,
    rows: groups.data.map(({ courses, group_members, group_join_requests, ...group }) => {
      const members = new Set(group_members.map(({ student_id }) => student_id));
      const held = new Set(group_join_requests.filter(({ student_id, status, expires_at }) =>
        !members.has(student_id) && (status === "paid" || expires_at === "infinity" || Date.parse(expires_at) > now)
      ).map(({ student_id }) => student_id));
      return {
        ...group, course_title: courses?.title ?? "",
        member_ids: [...members], held_seats: held.size,
      };
    }),
    courses: courses.data.map(({ id, title }) => ({ id, name: title })),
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

export async function groupEditorOptions(groupId:string){
  "use server";
  const account=await getAccount();
  if(!account?.roles.includes("admin")||typeof groupId!=="string"||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(groupId))return null;
  const client=ownerClient();
  const data=client&&await loadGroupManagement(client,{groupId});
  if(!data?.rows.length)return null;
  const members=new Set(data.rows[0].member_ids);
  return {courses:data.courses,students:data.students.filter(s=>!members.has(s.id))};
}
