import {canTeachGrade} from "@/features/structure/subject-catalog";
import { sessionClient } from "@/lib/supabase/server";
import { PageIntro } from "@/shared/components/shared";
import { PublicDirectory } from "@/features/teachers/public-directory";

export const metadata = { title: "المدرسين" };

export default async function TeachersPage() {
  const client = await sessionClient();
  const [response, stages, grades, assignments] = await Promise.all([
    client?.from("teacher_profiles").select("user_id,full_name,subjects!inner(name,active,category,grade_subjects(grade_id,school_system,branch,academic_year)),bio,portrait_path").eq("subjects.active",true).order("full_name").order("user_id"),
    client?.from("stages").select("id,name").order("position"),
    client?.from("grades").select("id,name,stage_id").order("position"),
    client?.rpc("directory_teacher_grades", {}, { get: true }),
  ]);
  const rows = Array.isArray(assignments?.data) ? assignments.data : [];
  const byTeacher = new Map<string, string[]>(rows.map(row => [row.user_id, row.grade_ids]));
  return <div className="container-shell py-8">
    <PageIntro title="المدرسين" />
    {!!response?.data?.length && (!assignments?.data || !grades?.data || !stages?.data) &&
      <p role="alert">تعذّر تحميل فلاتر المراحل والصفوف حاليًا.</p>}
    {response?.data ? <PublicDirectory stages={stages?.data ?? []} grades={grades?.data ?? []} teachers={response.data.map(teacher => ({
      id: teacher.user_id,
      gradeIds: (byTeacher.get(teacher.user_id) ?? []).filter(g=>{
        const subject=Array.isArray(teacher.subjects)?teacher.subjects[0]:teacher.subjects;
        return !!subject && canTeachGrade(subject,g);
      }),
      name: teacher.full_name,
      subject: (Array.isArray(teacher.subjects) ? teacher.subjects[0] : teacher.subjects)?.name?.trim() ?? "",
      bio: teacher.bio,
      photo: teacher.portrait_path,
    }))} /> : <p role="alert" className="soft-card p-5">تعذّر تحميل قائمة المدرسين حاليًا.</p>}
  </div>;
}
