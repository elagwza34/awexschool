import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { redirect } from "next/navigation";
import { PortalMetrics } from "@/components/layout/portal-metrics";
import { Button } from "@/components/ui/button";
import {
  getAccount,
  ownerClient,
  sessionClient,
} from "@/features/auth/supabase-server";
import { updateManagedAccount } from "@/features/auth/owner-administration-actions";
import { dashboardRoles } from "@/features/auth/dashboard-roles";

export const metadata = {
  title: "لوحة الإدارة",
};

export const dynamic = "force-dynamic";

type Metric = {
  label: string;
  value: number | null;
};

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{
    social?: string;
    role?: string;
    accountUpdate?: string;
  }>;
}) {
  const account = await getAccount();

  if (
    !account?.roles.some(
      (role) => role === "admin" || role === "owner"
    )
  ) {
    redirect("/account");
  }

  const canManagePlatform =
    account.roles.includes("owner");

  const { social, role, accountUpdate } = await searchParams;

  if (social) {
    redirect(
      `/admin/settings?social=${encodeURIComponent(social)}#social-links`
    );
  }

  if (role) {
    redirect(
      `/admin/permissions?role=${encodeURIComponent(role)}`
    );
  }

  const client = ownerClient();

  if (!client) {
    return (
      <main className="dashboard-width py-10">
        <div className="soft-card p-6">
          تعذر الاتصال بقاعدة البيانات.
        </div>
      </main>
    );
  }

  // Fetch exact counts from Supabase.
  async function count(
    table: string,
    filters: Record<string, string | boolean> = {}
  ): Promise<number | null> {
    let query = client!
      .from(table)
      .select("*", {
        head: true,
        count: "exact",
      });

    for (const [column, value] of Object.entries(
      filters
    )) {
      query = query.eq(column, value);
    }

    const { count, error } = await query;

    if (error) {
      console.error(
        `[Admin Dashboard] ${table}:`,
        error.message
      );
      return null;
    }

    return count ?? null;
  }

  async function metric(
    label: string,
    table: string,
    filters: Record<string, string | boolean> = {}
  ): Promise<Metric> {
    return {
      label,
      value: await count(table, filters),
    };
  }

  async function ownerActivityMetric(): Promise<Metric> {
    const session = await sessionClient();
    const result = await session?.from("owner_account_activity").select("id", {
      head: true,
      count: "exact",
    });
    if (result?.error) {
      console.error("[Admin Dashboard] owner_account_activity:", result.error.code);
    }
    return { label: "العمليات الإدارية", value: result?.error ? null : result?.count ?? null };
  }

  // Dashboard sections.
  const dashboardSections = Promise.all([
    // Users
    Promise.all([
      metric("إجمالي الحسابات", "profiles"),
      metric("الحسابات النشطة", "profiles", {
        status: "active",
      }),
      metric("الحسابات المعطلة", "profiles", {
        status: "disabled",
      }),
      metric("الحسابات المعلقة", "profiles", {
        status: "pending",
      }),
      metric("أولياء الأمور", "account_roles", {
        role_code: "parent",
      }),
      metric("روابط أولياء الأمور", "guardian_links"),
    ]),

    // Educational content
    Promise.all([
      metric("المراحل التعليمية", "stages"),
      metric("الصفوف الدراسية", "grades"),
      metric("المواد الدراسية", "subjects"),
      metric("المسودات", "courses", {
        status: "draft",
      }),
      metric("قيد المراجعة", "courses", {
        status: "review",
      }),
      metric("المقررات المؤرشفة", "courses", {
        status: "archived",
      }),
      metric("الوحدات التعليمية", "course_units"),
      metric("الدروس", "lessons"),
    ]),

    // Course enrollments
    Promise.all([
      metric("إجمالي الاشتراكات", "course_enrollments"),
      metric("الاشتراكات النشطة", "course_enrollments", {
        status: "active",
      }),
      metric("الاشتراكات المرفوضة", "course_enrollments", {
        status: "declined",
      }),
    ]),

    // Teachers
    Promise.all([
      metric("ملفات المدرسين", "teacher_profiles"),
      metric("إجمالي طلبات المدرسين", "teacher_applications"),
      metric("الطلبات المقبولة", "teacher_applications", {
        status: "accepted",
      }),
      metric("الطلبات المرفوضة", "teacher_applications", {
        status: "rejected",
      }),
    ]),

    // Learning groups
    Promise.all([
      metric("إجمالي المجموعات", "learning_groups"),
      metric("المجموعات المتوقفة", "learning_groups", {
        active: false,
      }),
      metric("عضويات المجموعات", "group_members"),
      metric("طلبات الانضمام", "group_join_requests"),
      metric("الطلبات المقبولة", "group_join_requests", {
        status: "approved",
      }),
    ]),

    // Class sessions
    Promise.all([
      metric("إجمالي الحصص", "class_sessions"),
      metric("الحصص المجدولة", "class_sessions", {
        status: "scheduled",
      }),
      metric("الحصص المكتملة", "class_sessions", {
        status: "completed",
      }),
      metric("الحصص الملغاة", "class_sessions", {
        status: "cancelled",
      }),
    ]),

    // Attendance
    Promise.all([
      metric("إجمالي سجلات الحضور", "session_attendance"),
      metric("الحضور", "session_attendance", {
        status: "present",
      }),
      metric("الغياب", "session_attendance", {
        status: "absent",
      }),
      metric("التأخير", "session_attendance", {
        status: "late",
      }),
    ]),

    // Assignments
    Promise.all([
      metric("الواجبات", "course_assignments"),
      metric("تسليمات الواجبات", "course_assignment_submissions"),
    ]),

    // Customer service
    Promise.all([
      metric("إجمالي الطلبات", "support_requests"),
      metric("الطلبات الجديدة", "support_requests", {
        status: "new",
      }),
      metric("قيد المعالجة", "support_requests", {
        status: "in-progress",
      }),
      metric("الطلبات المحلولة", "support_requests", {
        status: "resolved",
      }),
    ]),

    // Group chat — aggregate counts only
    Promise.all([
      metric("المحادثات الجماعية", "chat_threads"),
      metric("الرسائل", "chat_messages"),
      metric("عضويات المحادثات", "chat_participants"),
    ]),
  ]);

  const titles = [
    "المستخدمون والحسابات",
    "المحتوى التعليمي",
    "اشتراكات المقررات",
    "المدرسون وطلبات التقديم",
    "المجموعات التعليمية",
    "الحصص الدراسية",
    "الحضور والغياب",
    "الواجبات والتقييمات",
    "خدمة العملاء والدعم الفني",
    "المحادثات الجماعية",
  ];

  // Owner-only metrics
  const ownerSections = canManagePlatform
    ? await Promise.all([
        Promise.all([
          metric("المالكون", "account_roles", {
            role_code: "owner",
          }),
          metric("الإدارة", "account_roles", {
            role_code: "admin",
          }),
          metric("المديرون", "account_roles", {
            role_code: "manager",
          }),
          metric("الدعم الفني", "account_roles", {
            role_code: "support",
          }),
          metric("خدمة العملاء", "account_roles", {
            role_code: "customer_service",
          }),
          ownerActivityMetric(),
        ]),

        Promise.all([
          metric("إجمالي عمليات الدفع", "group_payments"),
          metric("عمليات الدفع الناجحة", "group_payments", {
            status: "succeeded",
          }),
          metric("عمليات الدفع المعلقة", "group_payments", {
            status: "pending",
          }),
          metric("عمليات الدفع الفاشلة", "group_payments", {
            status: "failed",
          }),
          metric("عمليات الاسترداد", "group_payments", {
            status: "refunded",
          }),
          metric("سجلات مستحقات المدرسين", "teacher_earnings"),
        ]),
      ])
    : [];

  const [sections, pendingEnrollments, pendingTeachers, pendingGroups, students, teachers, courses, groups] = await Promise.all([
    dashboardSections,
    count("course_enrollments", { status: "pending" }),
    count("teacher_applications", { status: "pending" }),
    count("group_join_requests", { status: "reserved" }),
    count("account_roles", { role_code: "student" }),
    count("account_roles", { role_code: "teacher" }),
    count("courses", { status: "published" }),
    count("learning_groups", { active: true }),
  ]);
  const highlights = [
    { label: "إجمالي الطلاب", count: students, href: "/admin/people?tab=student" },
    { label: "إجمالي المدرسين", count: teachers, href: "/admin/people?tab=teacher" },
    { label: "المقررات المنشورة", count: courses, href: "/admin/catalog?track=all" },
    { label: "المجموعات النشطة", count: groups, href: "/admin/groups?active=1" },
  ];

  const queues = [
    {
      label: "طلبات الالتحاق",
      count: pendingEnrollments,
      href: "/admin/catalog?tab=enrollments",
    },
    {
      label: "طلبات المدرسين",
      count: pendingTeachers,
      href: "/admin/teacher-applications?filter=pending",
    },
    { label: "طلبات الانضمام للمجموعات", count: pendingGroups, href: "/admin/group-requests" },
  ];

  // ==========================================
  // OWNER-ONLY ADMINISTRATION (moved from /owner)
  // ==========================================

  const staffRoles: Record<string, string> = {
    admin: "إدارة",
    manager: "مدير",
    support: "دعم فني",
    customer_service: "خدمة العملاء",
  };
  const statuses: Record<string, string> = {
    pending: "قيد التحقق",
    active: "نشط",
    disabled: "موقوف",
  };

  let ownerUsers: { id: string; email?: string }[] = [];
  let ownerProfiles: { user_id: string; display_name: string | null; status: string | null }[] | null = null;
  let ownerAssignedRoles: { user_id: string; role_code: string }[] | null = null;
  let ownerError = false;

  if (canManagePlatform) {
    const admin = ownerClient();
    const directory = await admin?.auth.admin.listUsers({ page: 1, perPage: 50 });
    ownerError = !directory || Boolean(directory.error);

    ownerUsers = directory?.data?.users ?? [];
    const ids = ownerUsers.map(({ id }) => id);

    if (admin && ids.length) {
      const [profiles, assignedRoles] = await Promise.all([
        admin.from("profiles").select("user_id,display_name,status").in("user_id", ids),
        admin.from("account_roles").select("user_id,role_code").in("user_id", ids),
      ]);
      ownerProfiles = profiles?.data ?? null;
      ownerAssignedRoles = assignedRoles?.data ?? null;
      ownerError ||= Boolean(profiles.error || assignedRoles.error);
    }
  }

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="dashboard-width space-y-8 pt-5 pb-10"
    >
      <header className="space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">
          نظرة عامة على المنصة
        </h1>
        <p className="text-sm text-muted-foreground">
          إحصائيات منصة LiveSchool من قاعدة البيانات
        </p>
      </header>

      <section aria-labelledby="admin-highlight-title" className="space-y-3">
        <h2 id="admin-highlight-title" className="text-lg font-bold">المؤشرات الرئيسية</h2>
        <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {highlights.map(({ label, count, href }) => <li key={href}>
            <Link href={href} className="soft-card block h-full p-4 hover:border-primary">
              <span className="block text-sm text-muted-foreground">{label}</span>
              <span className="font-bold">{count === null ? "غير متاح" : count.toLocaleString("ar-EG")}</span>
            </Link>
          </li>)}
        </ul>
      </section>

      {/* Pending review requests */}

      <section
        className="space-y-3"
        aria-labelledby="admin-review-title"
      >
        <h2
          id="admin-review-title"
          className="text-lg font-bold"
        >
          طلبات قيد المراجعة
        </h2>

        <ul className="grid gap-3 sm:grid-cols-2">
          {queues.map(({ label, count, href }) => (
            <li key={href}>
              <Link
                href={href}
                className="soft-card flex min-h-20 items-center justify-between gap-3 p-4 hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <span className="grid gap-1">
                  <span className="font-bold">
                    {label}
                  </span>

                  <span className="text-sm text-muted-foreground">
                    {count == null
                      ? "العدد غير متاح حاليًا"
                      : `عدد الطلبات المعلقة ${count.toLocaleString("ar-EG")}`}
                  </span>
                </span>

                <ArrowLeft
                  className="size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* General dashboard sections */}

      {sections.map((items, index) => (
        <section
          key={titles[index]}
          className="space-y-3"
          aria-labelledby={`dashboard-section-${index}`}
        >
          <h2
            id={`dashboard-section-${index}`}
            className="text-lg font-bold"
          >
            {titles[index]}
          </h2>

          <PortalMetrics items={items} />
        </section>
      ))}

      {/* Owner administration */}

      {canManagePlatform && (
        <>
          <section className="space-y-3">
            <h2 className="text-lg font-bold">
              إدارة الموظفين والصلاحيات
            </h2>

            <PortalMetrics items={ownerSections?.[0] ?? []} />
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold">
              الإحصائيات المالية
            </h2>

            <PortalMetrics items={ownerSections?.[1] ?? []} />
          </section>
        </>
      )}

      {/* Owner-only administration panels (moved from /owner) */}

      {canManagePlatform && (
        <>
          <section id="admin-accounts" className="space-y-3">
            <h2 className="text-lg font-bold">المستخدمون والفريق</h2>
            {ownerError && <p role="alert">تعذّر تحميل دليل الحسابات.</p>}
            {accountUpdate === "saved" && <p role="status">تم حفظ تحديث الحساب.</p>}
            {accountUpdate === "failed" && <p role="alert">تعذّر تحديث الحساب. راجع الحالة الحالية وحاول مرة أخرى.</p>}
            {!ownerError && (
              <ul className="divide-y">
                {ownerUsers.map((user) => {
                  const profile = ownerProfiles?.find(
                    ({ user_id }) => user_id === user.id
                  );
                  const roles =
                    (ownerAssignedRoles ?? [])
                      .filter(({ user_id }) => user_id === user.id)
                      .map(({ role_code }) => role_code as string) ?? [];
                  const managed =
                    profile &&
                    roles.length > 0 &&
                    !roles.includes("owner") &&
                    user.id !== account?.user.id;
                  const staffRole =
                    roles.length === 1 &&
                    Object.hasOwn(staffRoles, roles[0])
                      ? roles[0]
                      : null;
                  return (
                    <li key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {profile?.display_name ?? "حساب"}
                        </p>
                        <bdi className="break-all text-sm">
                          {user.email ?? user.id}
                        </bdi>
                        <p className="text-sm text-muted-foreground">
                          {roles
                            .map(
                              (key) =>
                                dashboardRoles.find(
                                  ({ role }) => role === key
                                )?.label ?? key
                            )
                            .join(", ")}
                          {profile && ` · ${statuses[profile.status ?? ""] ?? profile.status}`}
                        </p>
                      </div>
                      {managed && (
                        <div className="flex flex-wrap gap-2">
                          <form action={updateManagedAccount}>
                            <input type="hidden" name="account" value={user.id} />
                            <input type="hidden" name="kind" value="status" />
                            <input type="hidden" name="expected" value={profile?.status ?? ""} />
                            <Button
                              variant="outline"
                              name="value"
                              value={
                                profile?.status === "active"
                                  ? "disabled"
                                  : "active"
                              }
                            >
                              {profile?.status === "active"
                                ? "تعليق الحساب"
                                : "تفعيل الحساب"}
                            </Button>
                          </form>
                          {staffRole && (
                            <form
                              action={updateManagedAccount}
                              className="flex flex-wrap gap-2"
                            >
                              <input type="hidden" name="account" value={user.id} />
                              <input type="hidden" name="kind" value="staff_role" />
                              <input type="hidden" name="expected" value={staffRole} />
                              <select
                                aria-label="دور الفريق"
                                className="field w-auto"
                                name="value"
                                defaultValue=""
                                required
                              >
                                <option value="">اختر الدور</option>
                                {Object.entries(staffRoles)
                                  .filter(([value]) => value !== staffRole)
                                  .map(([value, label]) => (
                                    <option key={value} value={value}>
                                      {label}
                                    </option>
                                  ))}
                              </select>
                              <Button variant="outline">حفظ الدور</Button>
                            </form>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

        </>
      )}

      <footer className="border-t pt-4 text-sm text-muted-foreground">
        آخر تحميل للبيانات:{" "}
        {new Date().toLocaleString("ar-EG", {
          timeZone: "Africa/Cairo",
        })}
      </footer>
    </main>
  );
}
