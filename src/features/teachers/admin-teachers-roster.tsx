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
    <div className="overflow-x-auto rounded-xl border bg-white" tabIndex={0} role="region" aria-label="بيانات حسابات المدرسين">
      <table className="w-full min-w-[960px] text-start text-sm">
        <caption className="sr-only">حسابات المدرسين وبيانات التدريس</caption>
        <thead className="bg-secondary">
          <tr>{["المدرس", "المادة", "المؤهل", "سنوات الخبرة", "رقم الهاتف", "الحالة", "الملف", ...(manage ? ["الإجراءات"] : [])].map(label =>
            <th key={label} scope="col" className="whitespace-nowrap px-3 py-4 text-start">{label}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
      {teachers.map(({ user_id, display_name, status, teacher_profiles }) => {
        const name = teacher_profiles?.full_name ?? display_name;
        return (
          <tr key={user_id} className="align-top hover:bg-secondary/30 [&>td]:px-3 [&>td]:py-4">
            <th scope="row" className="px-3 py-3 text-start">
              <div className="flex min-w-40 items-center gap-2">
                <LiveTeacherPhoto name={name} path={teacher_profiles?.portrait_path ?? null} />
                <span className="break-words">{name}</span>
              </div>
            </th>
            <td>{teacher_profiles?.subjects?.name || "—"}</td>
            <td>{teacher_profiles?.qualification || "—"}</td>
            <td>{teacher_profiles?.experience_years ?? "—"}</td>
            <td><bdi>{teacher_profiles?.onboarding_details?.phone || "—"}</bdi></td>
            <td><span className={status === "active" ? "text-emerald-800" : "text-amber-900"}>{status === "active" ? "حساب نشط" : "حساب غير نشط"}</span></td>
            <td>{teacher_profiles ? (
              <details className="space-y-2 text-sm open:min-w-64">
                <summary className="min-h-11 cursor-pointer whitespace-nowrap font-semibold">تفاصيل الملف</summary>
                {teacher_profiles.onboarding_details?.governorate && <p>المحافظة: {teacher_profiles.onboarding_details?.governorate}</p>}
                {!!teacher_profiles.onboarding_details?.grades?.length && (
                  <p>الصفوف: {grades.filter(({ id }) => teacher_profiles.onboarding_details?.grades?.includes(id)).map(({ name: gradeName }) => gradeName).join("، ")}</p>
                )}
                {teacher_profiles.bio && <p className="whitespace-pre-line">{teacher_profiles.bio}</p>}
                {teacher_profiles.onboarding_details?.approach && <p className="whitespace-pre-line">{teacher_profiles.onboarding_details?.approach}</p>}
                {teacher_profiles.onboarding_details?.video?.startsWith("https://") && (
                  <a href={teacher_profiles.onboarding_details?.video} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-primary underline">الفيديو التعريفي</a>
                )}
              </details>
            ) : "الملف غير مكتمل"}</td>
            {manage && <td>
              <div className="flex flex-wrap items-center gap-1 pt-1">
                <AccountStatusControl userId={user_id} tab="teacher" name={name} status={status} />
                <DeleteUserControl userId={user_id} tab="teacher" name={name} />
              </div>
            </td>}
          </tr>
        );
      })}
    </tbody>
      </table>
    </div>
  );
}