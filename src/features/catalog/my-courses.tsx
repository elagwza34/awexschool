import { GuardianCourseList, type CourseRow, type GuardianPlan } from "./guardian-course-list";
import { redirect } from "next/navigation";
import { PortalMetrics } from "@/shared/components/layout/portal-metrics";
import { getAccount, sessionClient } from "@/lib/supabase/server";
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
  const result = learner ? await (await sessionClient())?.rpc("guardian_course_plans",{p_student:learner.student_id}) : null;
  const plans: GuardianPlan[] = Array.isArray(result?.data) ? result.data : [];
  const rows = new Map<string,CourseRow>();
  for (const request of requests) {
    rows.set(request.course_id,{id:request.course_id,
      title:titles.get(request.course_id) ?? "اسم المقرر غير متاح حاليًا",
      status:enrollmentStatuses[request.status] ?? "حالة غير معروفة"});
  }
  for (const plan of plans) {
    rows.set(plan.course,{id:plan.course,title:plan.title,
      status:plan.active ? enrollmentStatuses.active : "سجل الاشتراك",plan});
  }
  const can = (permission:string) => learner?.guardian_access == null || learner.guardian_access.includes(permission);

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

          {learner && (!result || result.error || !Array.isArray(result.data)) &&
            <p role="alert">تعذّر تحميل الخطط وحالة الوصول. المعروض طلبات الالتحاق فقط.</p>}
          {learner && rows.size>0 ? (
            <GuardianCourseList key={learner.student_id} student={learner.student_id}
              name={learner.profiles.display_name ?? "طالب مرتبط"} rows={Array.from(rows.values())}
              communication={can("communication")} finance={["finance","booking","payments"].some(can)}/>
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
