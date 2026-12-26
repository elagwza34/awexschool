import { sessionClient } from "@/lib/supabase/server";
import { PageIntro } from "@/shared/components/shared";
import { PublicDirectory } from "@/features/teachers/public-directory";

export const metadata = { title: "المدرسين" };

export default async function TeachersPage() {
  const client = await sessionClient();
  const [response, stages, grades] = await Promise.all([
    client?.rpc("public_teacher_index").order("full_name").order("user_id"),
    client?.from("stages").select("id,name").order("position"),
    client?.from("grades").select("id,name,stage_id").order("position"),
  ]);
  return (
    <div className="container-shell py-8">
      <PageIntro title="المدرسين" />
      {!!response?.data?.length && (!grades?.data || !stages?.data) && (
        <p role="alert">تعذّر تحميل فلاتر المراحل والصفوف حاليًا.</p>
      )}
      {response?.data ? (
        <PublicDirectory
          stages={stages?.data ?? []}
          grades={grades?.data ?? []}
          teachers={response.data.map(
            (teacher: {
              user_id: string;
              full_name: string;
              subject: string;
              grade_ids: string[];
              bio: string | null;
              portrait_path: string | null;
            }) => ({
              id: teacher.user_id,
              gradeIds: teacher.grade_ids,
              name: teacher.full_name,
              subject: teacher.subject,
              bio: teacher.bio,
              photo: teacher.portrait_path,
            }),
          )}
        />
      ) : (
        <p role="alert" className="soft-card p-5">
          تعذّر تحميل قائمة المدرسين حاليًا.
        </p>
      )}
    </div>
  );
}
