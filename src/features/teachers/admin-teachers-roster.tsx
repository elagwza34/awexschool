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

export function AdminTeachersRoster({
  teachers,
  grades,
  manage = false,
}: {
  teachers: TeacherAccount[];
  grades: { id: string; name: string }[];
  manage?: boolean;
}) {
  if (!teachers.length)
    return <p className="text-muted-foreground">مفيش حسابات مدرسين مسجلة.</p>;

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {teachers.map(({ user_id, display_name, status, teacher_profiles }) => {
        const name = teacher_profiles?.full_name ?? display_name;
        return (
          <li key={user_id} className="soft-card space-y-2 p-4">
            <div className="flex items-center gap-3">
              <LiveTeacherPhoto name={name} path={teacher_profiles?.portrait_path ?? null} />
              <h3 className="font-bold">{name}</h3>
            </div>
            <p className="text-sm">{status === "active" ? "حساب نشط" : "حساب غير نشط"}</p>
            {teacher_profiles ? (
              <p className="text-sm text-muted-foreground">
                {[teacher_profiles.subjects?.name, teacher_profiles.qualification].filter(Boolean).join(" · ")}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">ملف المدرس لسه ما اتكمّلش.</p>
            )}
            {teacher_profiles && (
              <details className="space-y-2 text-sm">
                <summary className="min-h-11 cursor-pointer py-3 font-semibold">تفاصيل الملف</summary>
                {teacher_profiles.experience_years != null && <p>سنوات الخبرة: {teacher_profiles.experience_years}</p>}
                {teacher_profiles.onboarding_details.phone && <p>رقم الهاتف: <bdi>{teacher_profiles.onboarding_details.phone}</bdi></p>}
                {teacher_profiles.onboarding_details.governorate && <p>المحافظة: {teacher_profiles.onboarding_details.governorate}</p>}
                {!!teacher_profiles.onboarding_details.grades?.length && (
                  <p>الصفوف: {grades.filter(({ id }) => teacher_profiles.onboarding_details.grades?.includes(id)).map(({ name: gradeName }) => gradeName).join("، ")}</p>
                )}
                {teacher_profiles.bio && <p className="whitespace-pre-line">{teacher_profiles.bio}</p>}
                {teacher_profiles.onboarding_details.approach && <p className="whitespace-pre-line">{teacher_profiles.onboarding_details.approach}</p>}
                {teacher_profiles.onboarding_details.video?.startsWith("https://") && (
                  <a href={teacher_profiles.onboarding_details.video} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-primary underline">الفيديو التعريفي</a>
                )}
              </details>
            )}
            {manage && (
              <div className="flex flex-wrap items-center gap-1 pt-1">
                <AccountStatusControl userId={user_id} tab="teacher" name={name} status={status} />
                <DeleteUserControl userId={user_id} tab="teacher" name={name} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}