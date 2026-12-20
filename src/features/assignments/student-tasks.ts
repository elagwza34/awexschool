import "server-only";
import { getAccount, ownerClient } from "@/lib/supabase/server";
import { assignmentScope, cairoDate } from "./live-assignment-access";
import { studentContext,studentGroups } from "@/features/enrollments/student-study";

export async function upcomingAssignments() {
  const account=await getAccount();
  const db=ownerClient();
  if(!account?.roles.includes("student")||!db) return null;
  const scope=await assignmentScope(db,"student",account.user.id);
  if(scope.error||!scope.ids) return null;
  if(!scope.ids.length) return [];
  const groups=await studentGroups(await studentContext());
  if(!groups) return null;
  const tasks=await db.from("course_assignments").select("id,title,due_on,group_id,course_id,allow_late")
    .in("course_id",scope.ids).is("archived_at",null).order("due_on",{ascending:true,nullsFirst:false});
  if(tasks.error||!tasks.data) return null;
  const available=tasks.data.filter(t=>(!t.group_id||groups.some(g=>g.group_id===t.group_id&&g.course_id===t.course_id))
    && (t.allow_late||!t.due_on||t.due_on>=cairoDate()));
  if(!available.length) return [];
  const done=await db.from("course_assignment_submissions").select("assignment_id")
    .eq("student_id",account.user.id).in("assignment_id",available.map(t=>t.id));
  if(done.error||!done.data) return null;
  const submitted=new Set(done.data.map(d=>d.assignment_id));
  return available.filter(t=>!submitted.has(t.id)).map(({id,title,due_on})=>({id,title,due_on}));
}
