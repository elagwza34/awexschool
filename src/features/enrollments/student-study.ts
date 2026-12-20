import "server-only";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";

export async function studentContext() {
  const account = await getAccount();
  if (!account?.roles.includes("student")) redirect("/account");
  return { id: account.user.id, name: account.name, db: await sessionClient() };
}

type Context = Awaited<ReturnType<typeof studentContext>>;
type Course = {
  course_id:string; student_id:string; course_title:string;
  total_lessons:number; completed_lessons:number; last_completed_at:string|null;
};
type Group = { group_id:string; group_name:string; course_title:string; course_id:string; enrolled_at:string };
export async function studentCourses({db,id}: Context) {
  const result = await db?.rpc("read_lesson_progress", {p_portal:"student"});
  if (!result || result.error || !Array.isArray(result.data)) return null;
  return (result.data as Course[]).filter(row=>row.student_id===id);
}
export async function studentGroups({db}:Context) {
  const result = await db?.rpc("student_my_groups_v2");
  return !result || result.error || !Array.isArray(result.data) ? null : result.data as Group[];
}

export async function studentSchedule(context: Context, now:Date, past=false) {
  const {db,id} = context;
  if (!db) return null;
  const [groups,remedial] = await Promise.all([
    studentGroups(context),
    db.from("remedial_memberships").select("class_id,joined_at").eq("student_id",id).is("removed_at",null),
  ]);
  if (!groups || remedial.error) return null;
  const groupDates = new Map(groups.map(g=>[g.group_id,Date.parse(g.enrolled_at)]));
  const remedialDates = new Map((remedial.data??[]).map(m=>[m.class_id,Date.parse(m.joined_at)]));
  const sessions = db.from("class_sessions").select("id,title,starts_at,ends_at,status,group_id,remedial_class_id,teacher_profiles(full_name)");
  const query = past ? sessions.lt("ends_at",now.toISOString()) : sessions.gt("ends_at",now.toISOString());
  const rows = await query.order("starts_at",{ascending:!past}).limit(100);
  if (rows.error) return null;
  return (rows.data??[]).filter(s=>{
    const joined = s.remedial_class_id ? remedialDates.get(s.remedial_class_id) : groupDates.get(s.group_id);
    return joined !== undefined && Date.parse(s.starts_at)>=joined;
  }).map(s=>({...s,teacherName:(Array.isArray(s.teacher_profiles)?s.teacher_profiles[0]:s.teacher_profiles)?.full_name,groupName:groups.find(g=>g.group_id===s.group_id)?.group_name}));
}
