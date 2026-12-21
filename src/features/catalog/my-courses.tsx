import Link from "next/link";
import { redirect } from "next/navigation";
import { PortalMetrics } from "@/shared/components/layout/portal-metrics";
import { getAccount } from "@/lib/supabase/server";
import { getCourseEnrollments, getEnrollmentLearners } from "./enrollment-actions";
import { LiveGuardianSelection } from "@/dashboards/shared/live-guardian-selection";
import { selectGuardianLearner } from "@/dashboards/shared/guardian-context";
import { listPublishedCourses } from "./live-catalog";

type Enrollment = {
  course_id: string;
  learner_name: string | null;
  status: string;
  student?: { display_name: string } | null;
  student_id?: string | null;
  requester_id?: string;
};

type Course = {
  id: string;
  title: string;
};

const enrollmentStatuses: Record<string, string> = {
  active: "التحاق مؤكد",
  pending: "قيد المراجعة",
  declined: "الطلب مرفوض",
};

export async function MyCourses({
  role,
  overview = false,
  requestedLearner,
}: {
  role: "parent";
  overview?: boolean;
  requestedLearner?: string | string[];
}) {
  const account = await getAccount();

  if (!account) {
    redirect("/login");
  }

  if (role !== "parent" || !account.roles.includes(role)) {
    redirect("/account?message=portal-denied");
  }

  let requests: Enrollment[] = [];
  let courses: Course[] = [];

  let enrollmentError = false;
  let catalogError = false;

  const [enrollmentResult, catalogResult, guardianResult] =
    await Promise.allSettled([
      getCourseEnrollments(),
      listPublishedCourses(),
      getEnrollmentLearners(),
    ]);

  if (
    enrollmentResult.status === "fulfilled" &&
    enrollmentResult.value.state === "ready"
  ) {
    requests = enrollmentResult.value.data;
  } else {
    enrollmentError = true;
  }

  if (
    catalogResult.status === "fulfilled" &&
    catalogResult.value.state === "ready"
  ) {
    courses = catalogResult.value.data;
  } else {
    catalogError = true;
  }

  const guardians = guardianResult.status === "fulfilled" && guardianResult.value?.state === "ready"
    ? guardianResult.value.data.filter(l=>l.guardian_access==null||l.guardian_access.includes("academic")) : null;
  const learner = selectGuardianLearner(guardians ?? [], requestedLearner);
  requests = learner ? requests.filter(({ student_id }) => student_id === learner.student_id) : [];

  const titles = new Map(
    courses.map(({ id, title }) => [id, title])
  );

  const unavailable = enrollmentError || !learner;

  const metrics = [
    {
      label: "إجمالي طلبات الالتحاق",
      value: unavailable ? null : requests.length,
    },
    {
      label: "التحاقات مؤكدة",
      value: unavailable
        ? null
        : requests.filter(
            ({ status }) => status === "active"
          ).length,
    },
    {
      label: "قيد المراجعة",
      value: unavailable
        ? null
        : requests.filter(
            ({ status }) => status === "pending"
          ).length,
    },
    {
      label: "الطلبات المرفوضة",
      value: unavailable
        ? null
        : requests.filter(
            ({ status }) => status === "declined"
          ).length,
    },
  ];

  return (
    <main
      id="main-content"
      className="dashboard-width space-y-4 pt-5 pb-10"
    >
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">
          مقررات الطالب
        </h1>

        <p className="text-sm text-muted-foreground">
          متابعة المقررات وطلبات الالتحاق
          وحالة الاشتراكات الدراسية.
        </p>
      </header>

      {enrollmentError && (
        <div
          role="alert"
          className="soft-card space-y-2 p-5"
        >
          <h2 className="font-bold">
            تعذّر تحميل طلبات الالتحاق
          </h2>

          <p className="text-sm text-muted-foreground">
            برجاء إعادة تحميل الصفحة والمحاولة مرة أخرى.
          </p>
        </div>
      )}

      {guardians
        ? <LiveGuardianSelection learners={guardians} selected={learner} />
        : <p role="alert">تعذّر تحميل الطلاب المرتبطين بحسابك.</p>}

      {overview && <PortalMetrics items={metrics} />}

      {!unavailable && (
        <>
          {catalogError &&
            requests.length > 0 && (
              <p
                role="alert"
                className="soft-card p-4 text-sm"
              >
                تعذّر تحميل أسماء المقررات حاليًا،
                ولكن بيانات الالتحاق متاحة.
              </p>
            )}

          {requests.length ? (
            <ul className="grid gap-3">
              {requests.map((request, index) => {
                const {
                  course_id,
                  learner_name,
                  status,
                  student,
                  student_id,
                  requester_id,
                } = request;

                // Prefer authoritative student identity.
                // Retain legacy names only for unresolved legacy rows.
                const learnerName =
                  student?.display_name?.trim() ||
                  (student_id == null
                    ? learner_name?.trim()
                    : null) ||
                  "غير محدد";

                const courseTitle =
                  titles.get(course_id);

                return (
                  <li
                    key={`${course_id}-${requester_id ?? index}-${student_id ?? "legacy"}`}
                    className="soft-card space-y-3 p-4"
                  >
                    {courseTitle ? (
                      <Link
                        href={`/courses/${encodeURIComponent(course_id)}`}
                        className="font-bold text-primary underline"
                      >
                        {courseTitle}
                      </Link>
                    ) : (
                      <h2 className="font-bold">
                        {courseTitle ??
                          "اسم المقرر غير متاح حاليًا"}
                      </h2>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-muted-foreground">
                        الطالب: {learnerName}
                      </p>

                      <span
                        className={`rounded-md px-3 py-1 text-sm font-semibold ${
                          status === "active"
                            ? "bg-green-500/10 text-green-800"
                            : status === "declined"
                              ? "bg-red-500/10 text-red-800"
                              : status === "pending"
                                ? "bg-amber-500/10 text-amber-800"
                                : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {enrollmentStatuses[status] ??
                          "حالة غير معروفة"}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="soft-card space-y-2 p-6">
              <h2 className="font-bold">
                لا توجد مقررات مسجلة
              </h2>

              <p className="text-sm text-muted-foreground">
                يمكنك تصفّح المقررات المتاحة
                وإرسال طلب الالتحاق بالمقرر المناسب.
              </p>
            </div>
          )}
        </>
      )}
    </main>
  );
}
