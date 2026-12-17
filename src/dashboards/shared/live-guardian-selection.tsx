import Link from "next/link";
import type { EnrollmentLearner } from "@/features/catalog/catalog-data";

export function LiveGuardianSelection({ learners, selected, progress }: {
  learners: readonly EnrollmentLearner[];
  selected: EnrollmentLearner | null;
  progress?: boolean;
}) {
  if (!learners.length) return <p className="soft-card p-4">لا يوجد طلاب مرتبطون بحسابك حاليًا.</p>;
  const destination = progress ? "/parent/progress" : "/parent/courses";
  return <div className="soft-card flex flex-wrap items-end gap-3 p-4">
    <form action={destination} className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 font-semibold">
        الطالب
        <select className="field" name="student" defaultValue={selected?.student_id ?? ""} required>
          {!selected && <option value="" disabled>اختر طالبًا</option>}
          {learners.map(({ student_id, profiles }) =>
            <option key={student_id} value={student_id}>{profiles.display_name ?? "طالب مرتبط"}</option>)}
        </select>
      </label>
      <button className="min-h-11 rounded-lg border px-4 font-semibold">عرض</button>
    </form>
    {selected && <Link className="inline-flex min-h-11 items-center text-primary underline"
      href={`${progress ? "/parent/courses" : "/parent/progress"}?student=${encodeURIComponent(selected.student_id)}`}>
      {progress ? "مقررات الطالب" : "تقدّم الطالب"}
    </Link>}
    {selected && <Link className="inline-flex min-h-11 items-center text-primary underline"
      href={`/parent/assignments?student=${encodeURIComponent(selected.student_id)}`}>واجبات الطالب</Link>}
    {selected && <Link className="inline-flex min-h-11 items-center text-primary underline"
      href={`/parent/attendance?student=${encodeURIComponent(selected.student_id)}`}>حضور الطالب</Link>}
    {selected && <Link className="inline-flex min-h-11 items-center text-primary underline"
      href={`/parent/schedule?student=${encodeURIComponent(selected.student_id)}`}>جدول الطالب</Link>}
    {!selected && <p role="alert">الطالب المحدد غير متاح لهذا الحساب.</p>}
  </div>;
}
