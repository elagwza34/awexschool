import Link from "next/link";
import { Button } from "@/shared/components/ui/button";
import { assignCourseTeacher } from "./admin-teacher-actions";

export function AdminTeacherAssignments({
  courses,
  groups,
  teacherNames,
  available,
  teachersError,
}: {
  courses: { id: string; title: string; teacher_id: string | null }[];
  groups: { id: string; name: string; teacher_id: string | null }[];
  teacherNames: Map<string, string>;
  available: { user_id: string }[];
  teachersError: boolean;
}) {
  return (
    <>
      <section className="space-y-3" aria-labelledby="teacher-course-assignments">
        <h2 id="teacher-course-assignments" className="text-lg font-bold">
          مسؤولو المقررات
        </h2>
        <p className="text-sm text-muted-foreground">
          إسناد مسؤول للمقرر اختياري. مدرس كل مجموعة بيتحدد من إعدادات المجموعة.
        </p>
        {courses.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {courses.map((course) => (
              <li key={course.id} className="soft-card space-y-3 p-4">
                <h3 className="font-semibold">{course.title}</h3>
                <form action={assignCourseTeacher.bind(null, course.id)} className="grid gap-2">
                  <label htmlFor={`teacher-${course.id}`} className="text-sm">
                    مسؤول المقرر
                  </label>
                  <select
                    id={`teacher-${course.id}`}
                    name="teacher"
                    className="field"
                    defaultValue={course.teacher_id ?? ""}
                  >
                    <option value="">بدون مسؤول</option>
                    {course.teacher_id &&
                      !available.some(({ user_id }) => user_id === course.teacher_id) && (
                        <option value={course.teacher_id} disabled>
                          {teacherNames.get(course.teacher_id) ?? "المدرس الحالي"} — غير متاح للإسناد
                        </option>
                      )}
                    {available.map(({ user_id }) => (
                      <option key={user_id} value={user_id}>
                        {teacherNames.get(user_id)}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="submit"
                    variant="outline"
                    className="justify-self-start"
                    disabled={teachersError}
                  >
                    حفظ الإسناد
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">مفيش مقررات منشورة.</p>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="teacher-group-assignments">
        <h2 id="teacher-group-assignments" className="text-lg font-bold">
          مدرسو المجموعات
        </h2>
        {groups.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {groups.map((group) => (
              <li key={group.id} className="soft-card space-y-2 p-4">
                <h3 className="font-semibold">{group.name}</h3>
                <p className="text-sm text-muted-foreground">
                  {teacherNames.get(group.teacher_id ?? "") ?? "بيانات المدرس غير متاحة"}
                </p>
                <Link
                  href={`/admin/group-requests?group=${group.id}`}
                  className="inline-flex min-h-11 items-center text-sm text-primary underline"
                >
                  تعديل المجموعة
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">مفيش مجموعات مسجلة.</p>
        )}
      </section>
    </>
  );
}