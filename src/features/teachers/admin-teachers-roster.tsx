import {linkedProfiles} from "./profile-status-data";
import {reviewProgress} from "./profile-status";
import { StudentDisplayName } from "@/features/enrollments/student-display-name";
import {directoryPage,type DirectoryQuery} from "@/features/auth/admin-directory";
import {AdminDataTable} from "@/dashboards/admin/components/admin-data-table";
import { LiveTeacherPhoto } from "@/shared/components/live-teacher-photo";
import { DeleteUserControl } from "@/dashboards/admin/components/delete-user-control";
import { AccountStatusControl } from "@/dashboards/admin/components/account-status-control";
import type { TeacherApplicationDraft } from "./teacher-onboarding-dialog";

export type TeacherAccount = {
  user_id: string;
  display_name: string;
  status: string;
  teacher_profiles: {
    full_name: string;
    qualification: string | null;
    subjects: { name: string } | null;
    experience_years: number | null;
    portrait_path: string | null;
    bio: string | null;
    onboarding_details: NonNullable<TeacherApplicationDraft["details"]>;
  } | null;
};

export const teacherAccountSelect =
  "user_id,display_name,status,account_roles!inner(role_code),teacher_profiles(full_name,qualification,subjects(name),experience_years,portrait_path,bio,onboarding_details)";


import {ownerClient} from "@/lib/supabase/server";

export async function AdminTeachersRoster({tab,query,grades=[]}:{
 tab:string;query:DirectoryQuery;grades?:{id:string;name:string}[];
}){
 const {rows,...data}=await directoryPage(tab,query);
 const teachers=tab==="teacher"&&rows.length?await ownerClient()?.from("profiles").select(teacherAccountSelect)
  .eq("account_roles.role_code","teacher").in("user_id",rows.map(r=>r.id))
  .overrideTypes<TeacherAccount[],{merge:false}>():null;
 const profiles=await linkedProfiles(tab==="teacher"?rows.map(row=>row.id):[]);
 const entries=rows.map(row=>{
  const teacher_profiles=teachers?.data?.find(t=>t.user_id===row.id)?.teacher_profiles;
  const linked=profiles.get(row.id);
  return {...row,complete:linked?.complete,qualification:teacher_profiles?.qualification??undefined,experience:teacher_profiles?.experience_years?.toString(),
   photo:teacher_profiles?<span className="[&>*]:size-8! [&>*]:text-xs!"><LiveTeacherPhoto name={row.name} path={teacher_profiles.portrait_path}/></span>:null,
   details:<>
    {linked&&<p>استكمال الملف · {reviewProgress([],linked).count} / 5 · {linked.missing.filter(Boolean).join(" · ")}</p>}
    {tab==="student"&&row.state==="active"&&row.roles==="student"&&<StudentDisplayName id={row.id} name={row.name}/>}
    {teacher_profiles&&<section className="space-y-2 rounded-xl bg-slate-50 p-4 leading-7 empty:hidden">
                {teacher_profiles.onboarding_details?.governorate && <p>المحافظة: {teacher_profiles.onboarding_details?.governorate}</p>}
                {!!teacher_profiles.onboarding_details?.grades?.length && (
                  <p>الصفوف: {grades.filter(({ id }) => teacher_profiles.onboarding_details?.grades?.includes(id)).map(({ name: gradeName }) => gradeName).join("، ")}</p>
                )}
                {teacher_profiles.bio && <p className="whitespace-pre-line">{teacher_profiles.bio}</p>}
                {teacher_profiles.onboarding_details?.approach && <p className="whitespace-pre-line">{teacher_profiles.onboarding_details?.approach}</p>}
                {teacher_profiles.onboarding_details?.video?.startsWith("https://") && (
                  <a href={teacher_profiles.onboarding_details?.video} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-primary underline">الفيديو التعريفي</a>
                )}
    </section>}
    <div className="flex flex-wrap items-center gap-2 [&>button]:border [&>button]:rounded-lg"><h3 className="me-auto font-bold">إدارة الحساب</h3>
     <AccountStatusControl userId={row.id} tab={tab} name={row.name} status={row.state}/>
     <DeleteUserControl userId={row.id} tab={tab} name={row.name}/>
    </div>
   </>};
 });
 return <AdminDataTable tab={tab} data={{...data,error:data.error||!!teachers?.error}} entries={entries}/>;
}
