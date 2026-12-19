import Link from "next/link";
import { TeacherApplicationTime } from "@/features/teachers/teacher-application-time";
import { ProfileReviewQueue } from "@/features/teachers/profile-review";
import { EditionWorkspace } from "@/features/catalog/edition-workspace";
import { GroupAllocation } from "@/features/enrollments/group-allocation";
import { ChatReviewQueue } from "@/features/messaging/review-queue";
import { AdminRules } from "@/features/attendance/admin-rules";
import {Evaluations} from "@/features/remedial-classes/evaluations";
import {TeacherReviews} from "@/features/teachers/teacher-reviews";
import { AdminOperations } from "@/features/teachers/operation-history";
import { Recordings } from "@/features/integrations/meetings/recordings";
import { ServiceControls } from "@/features/support/service-controls";
import { SessionRequests } from "@/features/sessions/session-requests";
import { ProviderReviews } from "@/features/integrations/meetings/provider-reviews";
import { Qualifications } from "@/features/teachers/qualification-review";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { DeleteUserControl } from "@/dashboards/admin/components/delete-user-control";
import { AccountStatusControl } from "@/dashboards/admin/components/account-status-control";
import { AdminTabNav } from "@/dashboards/admin/components/admin-tab-nav";
import { AdminTeachersRoster, teacherAccountSelect, type TeacherAccount } from "@/features/teachers/admin-teachers-roster";
import { teacherNavLinks } from "@/features/teachers/admin-teachers-nav";
import { AddUserDialog } from "@/dashboards/admin/components/add-user-dialog";
import { formatCount, formatMinorCurrency } from "@/dashboards/admin/components/overview/format";
import { StructureManager } from "@/dashboards/admin/components/structure-manager";
import { AdminGroupsManager } from "@/features/enrollments/admin-groups-manager";
import { loadGroupManagement } from "@/features/enrollments/admin-learning-groups";
import { reviewGroupSeat } from "@/features/enrollments/live-group-seat-actions";
import { isGroupReservationExpired, reviewableGroupRequests } from "@/features/enrollments/live-group-seats";
import { Button } from "@/shared/components/ui/button";

const deleteMessages: Record<string, string> = {
  deleted: "تم الحذف بنجاح.",
  invalid: "طلب غير صالح.",
  self: "لا يمكنك تنفيذ هذا الإجراء على حسابك الحالي.",
  "last-admin": "لا يمكن تعطيل أو حذف آخر مدير في المنصة.",
  blocked: "تعذر الحذف لوجود سجلات مرتبطة (حضور/مدفوعات/تعليم) يجب الاحتفاظ بها.",
  "delete-failed": "تعذر تنفيذ الإجراء. تحقق من البيانات المرتبطة.",
  deactivated: "تم تعطيل الملف وتأكيد الحظر وعدم وجود جلسات أو رموز تحديث نشطة.",
  "status-unknown": "تعذّر تأكيد النتيجة. راجع حالة الحساب وسجل العملية قبل إعادة المحاولة.",
  "status-incomplete": "الملف معطّل. لم يكتمل التحقق من المصادقة والجلسات. أعد نفس الإجراء.",
  "status-busy": "توجد عملية معلقة. راجع السجل وأعد نفس الإجراء بعد انتهاء المهلة.",
  "status-failed": "رُفض تغيير حالة الحساب.",
  reactivated: "تم تفعيل المستخدم.",
  created: "تم إنشاء المستخدم بنجاح.",
  "create-failed": "تعذر إنشاء المستخدم. تحقق من البيانات وحاول مجددًا.",
  saved: "تم الحفظ بنجاح.",
  duplicate: "الاسم مستخدم بالفعل.",
  "in-use": "لا يمكن الحذف لوجود بيانات مرتبطة بهذا العنصر.",
  failed: "تعذر التنفيذ. تحقق من البيانات وحاول مجددًا.",
  "group-approved": "تم قبول الطلب وتفعيل عضوية الطالب.",
  "group-rejected": "تم رفض الطلب وإتاحة المقعد.",
  "group-review-failed": "تعذرت مراجعة الطلب. تحقق من حالة الطلب والمجموعة.",
};

const pageSize = 20;
const dateFormat = new Intl.DateTimeFormat("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" });
const statuses: Record<string, string> = {
  active: "نشط", disabled: "موقوف", pending: "معلّق",
  present: "حاضر", absent: "غائب", late: "متأخر",
  new: "جديد", "in-progress": "قيد المعالجة", resolved: "تم الحل",
};

const directoryTabs = [
  { key: "student", label: "الطلاب" },
  { key: "teacher", label: "المدرسون" },
  { key: "parent", label: "أولياء الأمور" },
  { key: "admin", label: "المشرفون" },
  { key: "archived", label: "الأرشيف" },
];
const structureTabs = [
  { key: "stages", label: "المراحل التعليمية" },
  { key: "grades", label: "الصفوف الدراسية" },
  { key: "subjects", label: "المواد الدراسية" },
];

type Item = { id: string; label: string; detail?: string; href?: string; userId?: string; tab?: string; status?: string; reviewGroup?: boolean };

export type AdminModuleQuery = { tab?: string; page?: string; q?: string; session?: string; group?: string; active?: string; message?: string; blocked?: string; view?: string; saved?: string };

export default async function AdministrationModule({ module, searchParams }: {
  module: "approvals" | "people" | "structure" | "groups" | "attendance" | "service" | "system" | "search";
  searchParams: Promise<AdminModuleQuery>;
}) {
  const [account, query] = await Promise.all([getAccount(), searchParams]);
  if (!account?.roles.some((role) => role === "admin" || role === "owner")) redirect("/account");
  const privileged = ownerClient();
  const session = await sessionClient();
  const page = /^(?:[1-9]\d{0,2})$/.test(query.page ?? "") ? Number(query.page) : 1;
  const start = (page - 1) * pageSize;
  const term = typeof query.q === "string" ? query.q.trim().slice(0, 80) : "";
  const pattern = "%" + term.replace(/[\\%_]/g, "\\$&") + "%";
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  const sessionId = uuid.test(query.session ?? "") ? query.session : undefined;
  const groupId = uuid.test(query.group ?? "") ? query.group : undefined;
  const items: Item[] = [];
  let custom: ReactNode = null;
  let links: { id: string; href: string; label: string }[] = [];
  let activeLink = "";
  let failed = false;
  let more = false;
  let showSearch = false;
  let title = "";

  if (module === "approvals") {
    title = "الطلبات والموافقات";
    const [dues, teacherApps, enrollments, groupRequests, remedialMembers, review] = await Promise.all([
      privileged?.from("teacher_earnings").select("amount_minor", { count: "exact" }).is("paid_at", null),
      privileged?.from("teacher_applications").select("*", { head: true, count: "exact" }).eq("status", "pending"),
      privileged?.from("course_enrollments").select("*", { head: true, count: "exact" }).eq("status", "pending"),
      privileged ? reviewableGroupRequests(privileged) : null,
      privileged?.from("remedial_join_requests").select("*", { head: true, count: "exact" }).eq("status", "pending"),
      privileged?.from("courses").select("*", { head: true, count: "exact" }).eq("status", "review"),
    ]);
    failed = [dues, teacherApps, enrollments, groupRequests, remedialMembers, review].some(
      (result) => !result || Boolean(result.error),
    );
    const duesMinor = !dues?.data || dues.error || dues.count !== dues.data.length
      ? null
      : (dues?.data ?? []).reduce(
          (sum, row) => sum + Number((row as { amount_minor: number }).amount_minor),
          0,
        );
    const boxes = [
      { id: "review", title: "مقررات قيد المراجعة", value: formatCount(review?.count ?? null), href: "/admin/catalog?tab=review" },
      { id: "dues", title: "إجمالي مستحقات المدرسين", value: formatMinorCurrency(duesMinor), href: "/finance" },
      { id: "teachers", title: "طلبات المدرسين", value: formatCount(teacherApps?.count ?? null), href: "/admin/teacher-applications?filter=pending" },
      { id: "enrollments", title: "طلبات الالتحاق", value: formatCount(enrollments?.count ?? null), href: "/admin/catalog?tab=enrollments" },
      { id: "groups", title: "طلبات الانضمام للمجموعات", value: formatCount(groupRequests?.count ?? null), href: "/admin/group-requests" },
      { id: "remedial", title: "طلبات الانضمام لفصول التقوية", value: formatCount(remedialMembers?.count ?? null), href: "/admin/remedial-classes" },
    ];
    custom = (
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-3">
        {boxes.map((box) => (
          <li key={box.id} className="min-w-0">
            <Link
              href={box.href}
              className="soft-card flex h-full flex-col gap-1 p-4 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="text-[13px] font-semibold leading-snug text-muted-foreground">{box.title}</span>
              <span className="text-2xl font-bold tabular-nums">{box.value}</span>
              <span className="mt-auto text-[11px] font-semibold text-primary">عرض</span>
            </Link>
          </li>
        ))}
      </ul>
    );
  } else if (module === "people") {
    title = "إدارة المستخدمين";
    const tab = directoryTabs.find(({ key }) => key === query.tab) ?? directoryTabs[0];
    links = directoryTabs.map(({ key, label }) => ({ id: "tab-" + key, label, href: "/admin/people?tab=" + key }));
    activeLink = "tab-" + tab.key;
    if (tab.key === "teacher") {
      const view = ["accounts", "applications", "finance"].includes(query.view ?? "")
        ? (query.view as string)
        : "accounts";
      const innerNav = (
        <AdminTabNav
          label="أقسام إدارة المدرسين"
          items={teacherNavLinks
            .filter((link) => link.id !== "finance")
            .map((link) => ({ ...link, href: `/admin/people?tab=teacher&view=${link.id}` }))}
          active={view}
        />
      );
      if (view === "applications") {
        const apps = await privileged?.from("teacher_applications")
          .select("id,full_name,email,status,created_at").eq("status", "pending")
          .order("created_at", { ascending: false }).range(start, start + pageSize);
        failed = !apps || Boolean(apps.error);
        more = (apps?.data?.length ?? 0) > pageSize;
        custom = (
          <div className="space-y-4">
            {innerNav}
            {apps?.data?.length ? (
              <ul className="divide-y rounded-lg border bg-white">
                {apps.data.map((app) => (
                  <li key={app.id} className="p-4">
                    <Link href={`/admin/teacher-applications?application=${app.id}`} className="font-semibold underline">
                      {app.full_name}
                    </Link>
                    <TeacherApplicationTime createdAt={app.created_at} />
                    <p className="text-sm text-muted-foreground">
                      {app.email} · {statuses[app.status] ?? app.status}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">مفيش طلبات تقديم.</p>
            )}
          </div>
        );
      } else if (view === "finance") {
        const teachers = await privileged?.from("profiles").select(teacherAccountSelect)
          .eq("account_roles.role_code", "teacher").order("display_name")
          .overrideTypes<TeacherAccount[], { merge: false }>();
        failed = !teachers || Boolean(teachers.error);
        const roster = teachers?.data ?? [];
        custom = (
          <div className="space-y-4">
            {innerNav}
            <div className="soft-card p-4">
              <p className="mb-3 text-sm text-muted-foreground">عرض مستحقات المدرسين والمحاسبة المالية.</p>
              <ul className="divide-y">
                {roster.map((teacher) => (
                  <li key={teacher.user_id} className="flex items-center justify-between gap-3 py-2">
                    <span className="font-semibold">{teacher.teacher_profiles?.full_name ?? teacher.display_name}</span>
                    <Link href="/finance" className="text-sm text-primary underline">عرض المستحقات</Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        );
      } else {
        let read = privileged?.from("profiles").select(teacherAccountSelect)
          .eq("account_roles.role_code", "teacher").order("display_name");
        if (term) read = read?.ilike("display_name", pattern);
        const [teachers, grades] = await Promise.all([
          read?.overrideTypes<TeacherAccount[], { merge: false }>(),
          session?.from("grades").select("id,name").order("stage_id").order("position"),
        ]);
        failed = !teachers || Boolean(teachers.error);
        custom = (
          <div className="space-y-4">
            {innerNav}
            <AdminTeachersRoster teachers={teachers?.data ?? []} grades={grades?.data ?? []} manage />
          </div>
        );
      }
    } else if (tab.key === "archived") {
      let read = privileged?.from("profiles")
        .select("user_id,display_name,status,created_at,account_roles(role_code)")
        .eq("status", "disabled").order("display_name").order("user_id").range(start, start + pageSize);
      if (term) read = read?.ilike("display_name", pattern);
      const result = await read;
      failed = !result || Boolean(result.error);
      more = (result?.data?.length ?? 0) > pageSize;
      for (const row of result?.data?.slice(0, pageSize) ?? []) {
        const roles = (row.account_roles as unknown as { role_code: string }[] | null) ?? [];
        items.push({
          id: row.user_id, label: row.display_name,
          detail: [roles.map((role) => role.role_code).join("، "), statuses[row.status] ?? row.status, dateFormat.format(new Date(row.created_at))].filter(Boolean).join(" · "),
          userId: row.user_id, tab: "archived", status: row.status,
        });
      }
    } else {
      let read = privileged?.from("profiles")
        .select("user_id,display_name,status,created_at,account_roles!inner(role_code)")
        .eq("account_roles.role_code", tab.key).neq("status", "disabled").order("display_name").order("user_id").range(start, start + pageSize);
      if (term) read = read?.ilike("display_name", pattern);
      const result = await read;
      failed = !result || Boolean(result.error);
      more = (result?.data?.length ?? 0) > pageSize;
      for (const row of result?.data?.slice(0, pageSize) ?? []) items.push({
        id: row.user_id, label: row.display_name, detail: [statuses[row.status] ?? row.status, dateFormat.format(new Date(row.created_at))].join(" · "),
        userId: row.user_id, tab: tab.key, status: row.status,
      });
    }
  } else if (module === "structure") {
    title = "الهيكل التعليمي";
    const tab = structureTabs.find(({ key }) => key === query.tab) ?? structureTabs[0];
    links = structureTabs.map(({ key, label }) => ({ id: "tab-" + key, label, href: "/admin/structure?tab=" + key }));
    activeLink = "tab-" + tab.key;
    const [result, stages] = await Promise.all([
        tab.key === "grades"
          ? session?.from("grades").select("id,name,stage_id,image_path").order("name").order("id").range(start, start + pageSize)
        : tab.key === "stages"
          ? session?.from("stages").select("id,name,image_path").order("name").order("id").range(start, start + pageSize)
          : session?.from(tab.key).select("id,name,image_path").order("name").order("id").range(start, start + pageSize),
      tab.key === "grades" ? session?.from("stages").select("id,name").order("name") : null,
    ]);
    failed = !result || Boolean(result.error);
    more = (result?.data?.length ?? 0) > pageSize;
    custom = (
      <StructureManager
        kind={tab.key as "stages" | "grades" | "subjects"}
        items={result?.data ?? []}
        stages={stages?.data ?? []}
      />
    );
  } else if (module === "groups") {
    title = "المجموعات التعليمية";
    const tab = query.tab === "requests" ? "requests" : "groups";
    links = [
      { id: "groups", href: "/admin/groups", label: "المجموعات" },
      { id: "requests", href: "/admin/groups?tab=requests", label: "طلبات الانضمام" },
    ];
    activeLink = tab === "requests" ? "requests" : "groups";
    showSearch = false;
    if (tab === "requests") {
      const result = await privileged?.from("group_join_requests")
        .select("id,status,fee_minor,created_at,expires_at,reviewed_at,learning_groups(name),student:profiles!group_join_requests_student_id_fkey(display_name)")
        .order("created_at", { ascending: false }).order("id").range(start, start + pageSize);
      failed = !result || Boolean(result.error);
      more = (result?.data?.length ?? 0) > pageSize;
      const reqStatuses: Record<string, string> = { reserved: "محجوز", expired: "منتهي", paid: "مدفوع", approved: "مقبول", rejected: "مرفوض" };
      const money = new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP" });
      type JoinRequestRow = { id: string; status: string; fee_minor: number; created_at: string; expires_at: string; reviewed_at: string | null; learning_groups: { name: string } | { name: string }[] | null; student: { display_name: string } | { display_name: string }[] | null };
      for (const row of (result?.data ?? []).slice(0, pageSize) as unknown as JoinRequestRow[]) {
        const groupRel = Array.isArray(row.learning_groups) ? row.learning_groups[0] : row.learning_groups;
        const studentRel = Array.isArray(row.student) ? row.student[0] : row.student;
        const expiry = new Date(row.expires_at);
        const hasExpiry = Number.isFinite(expiry.getTime());
        const expired = row.status === "reserved" && isGroupReservationExpired(row.expires_at);
        items.push({
          id: row.id,
          label: [studentRel?.display_name, groupRel?.name].filter(Boolean).join(" · ") || "طلب انضمام",
          detail: [reqStatuses[expired ? "expired" : row.status] ?? row.status, money.format((row.fee_minor ?? 0) / 100), `تقديم الطلب: ${dateFormat.format(new Date(row.created_at))}`, row.reviewed_at ? `المراجعة: ${dateFormat.format(new Date(row.reviewed_at))}` : hasExpiry && row.status === "reserved" ? `انتهاء الحجز: ${dateFormat.format(expiry)}` : null].filter(Boolean).join(" · "),
          reviewGroup: row.status === "paid" || (row.status === "reserved" && !expired),
        });
      }
    } else {
      const data = privileged && await loadGroupManagement(privileged, {
        namePattern: term ? pattern : undefined, groupId, active: query.active === "1", start, end: start + pageSize,
      });
      failed = !data;
      if (data) {
        more = data.rows.length > pageSize;
        const saved = uuid.test(query.saved ?? "") ? query.saved : undefined;
        custom = <AdminGroupsManager key={saved ?? query.message} {...data} rows={data.rows.slice(0, pageSize)} saved={saved} redirectTo="/admin/groups" />;
      }
    }
  } else if (module === "attendance") {
    title = "الحضور والغياب";
    links = [{ id: "schedule", href: "/admin/schedule", label: "جدول الحصص" }];
    let read = privileged?.from("session_attendance").select("session_id,student_id,status,marked_at,class_sessions!inner(title,group_id),profiles!session_attendance_student_id_fkey(display_name)")
      .order("marked_at", { ascending: false }).order("session_id").order("student_id").range(start, start + pageSize);
    if (sessionId) read = read?.eq("session_id", sessionId);
    if (groupId) read = read?.eq("class_sessions.group_id", groupId);
    const result = await read;
    failed = !result || Boolean(result.error);
    more = (result?.data?.length ?? 0) > pageSize;
    for (const row of result?.data?.slice(0, pageSize) ?? []) {
      const lesson = row.class_sessions as unknown as { title: string } | null;
      const student = row.profiles as unknown as { display_name: string } | null;
      items.push({ id: row.session_id + row.student_id, label: student?.display_name ?? "سجل حضور", detail: [lesson?.title, statuses[row.status] ?? row.status, dateFormat.format(new Date(row.marked_at))].filter(Boolean).join(" · ") });
    }
  } else if (module === "service") {
    title = "دعم العملاء";
    links = [{ id: "messages", href: "/messages", label: "صندوق المحادثات" }, { id: "reports", href: "/reports?domain=operations", label: "تقارير العمليات" }];
    const scoped = account.roles.includes("admin") ? privileged : session;
    const result = await scoped?.from("support_requests").select("id,title,status,created_at")
      .order("created_at", { ascending: false }).order("id").range(start, start + pageSize);
    failed = !result || Boolean(result.error);
    more = (result?.data?.length ?? 0) > pageSize;
    for (const row of result?.data?.slice(0, pageSize) ?? []) items.push({
      id: row.id, label: row.title, detail: [statuses[row.status] ?? row.status, dateFormat.format(new Date(row.created_at))].join(" · "),
    });
  } else if (module === "system") {
    title = "حالة النظام";
    const result = await session?.from("stages").select("id").limit(1);
    items.push(
      { id: "app", label: "التطبيق", detail: "استجابت هذه الصفحة لطلبك" },
      { id: "db", label: "اتصال قاعدة البيانات", detail: result && !result.error ? "نجح فحص القراءة" : "فحص القراءة غير متاح" },
      { id: "backup", label: "النسخ الاحتياطي والاستعادة", detail: "لا توجد نتيجة استعادة حديثة موثّقة في هذه الواجهة" },
    );
  } else {
    title = "البحث في الإدارة";
    showSearch = true;
    if (term.length >= 2) {
      const [courses, groups] = await Promise.all([
        session?.from("courses").select("id,title,track").eq("status", "published").ilike("title", pattern)
          .order("title").order("id").range(start, start + pageSize),
        session?.from("learning_groups").select("id,name").eq("active", true).ilike("name", pattern)
          .order("name").order("id").range(start, start + pageSize),
      ]);
      failed = !courses || !groups || Boolean(courses.error || groups.error);
      more = (courses?.data?.length ?? 0) > pageSize || (groups?.data?.length ?? 0) > pageSize;
      for (const row of courses?.data?.slice(0, pageSize) ?? []) items.push({
        id: "course-" + row.id, label: row.title, detail: "مقرر منشور",
        href: "/admin/catalog?" + new URLSearchParams({ track: row.track, course: row.id }),
      });
      for (const row of groups?.data?.slice(0, pageSize) ?? []) items.push({
        id: "group-" + row.id, label: row.name, detail: "مجموعة تعليمية", href: "/admin/groups?group=" + row.id,
      });
    }
  }

  const path = "/admin/" + module;
  const pageLink = (next: number) => path + "?" + new URLSearchParams({
    ...(query.tab ? { tab: query.tab } : {}), ...(term ? { q: term } : {}),
    ...(groupId ? { group: groupId } : {}), ...(sessionId ? { session: sessionId } : {}),
    ...(query.active === "1" ? { active: "1" } : {}), page: String(next),
  });
  const linkClass = "inline-flex min-h-11 items-center rounded-md border px-3 text-sm font-semibold hover:bg-secondary";
  const blockedTables = (query.blocked ?? "").split(",").map((name) => name.trim()).filter(Boolean);
  return <main id="main-content" className="dashboard-width space-y-5 py-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="flex items-center gap-2">
        {module === "people" && (
          <AddUserDialog
            defaultRole={query.tab && ["student", "parent", "teacher", "admin"].includes(query.tab) ? query.tab : "student"}
          />
        )}
      </div>
    </div>
    {blockedTables.length > 0 ? (
      <p role="alert" className="text-sm font-semibold text-destructive">
        تعذر الحذف النهائي لوجود سجلات مرتبطة يجب الاحتفاظ بها في: {blockedTables.join("، ")}.
        استخدم «تعطيل» بدلًا من الحذف لإيقاف الحساب مع الحفاظ على البيانات.
      </p>
    ) : query.message && deleteMessages[query.message] ? (
      <p role="status" className="text-sm font-semibold text-primary">{deleteMessages[query.message]}</p>
    ) : null}
    {links.length > 0 && <AdminTabNav label="روابط القسم" items={links} active={activeLink} />}
    {module==="service"&&account.roles.includes("admin")&&<ServiceControls message={query.message}/>}
    {module==="approvals"&&<>
      {query.message==="invalid-review"&&<p role="alert">تعذر حفظ القرار. أدخل سبب الرفض وتحقق أن الطلب ما زال قيد المراجعة.</p>}
      {query.message==="reviewed"&&<p role="status">تم تسجيل قرار المراجعة.</p>}
      <ProfileReviewQueue/>
      <GroupAllocation message={query.message}/>
      <AdminRules message={query.message}/>
      <AdminOperations/>
      {account.roles.includes("admin") && <ChatReviewQueue/>}
      <TeacherReviews admin/>
      <Evaluations view="admin"/>
      <Recordings admin message={query.message}/>
      <SessionRequests admin message={query.message}/>
      <ProviderReviews message={query.message}/>
      <Qualifications admin message={query.message}/>
      <EditionWorkspace admin/>
    </>}
    {showSearch && <form action={path} className="flex flex-wrap gap-2">
      {query.tab && <input type="hidden" name="tab" value={query.tab} />}
      {query.active === "1" && <input type="hidden" name="active" value="1" />}
      <label className="flex min-w-0 flex-1 items-center gap-2">بحث
        <input name="q" type="search" defaultValue={term} maxLength={80} className="min-h-11 min-w-0 flex-1 rounded-md border px-3" />
      </label>
      <button className={linkClass}>بحث</button>
    </form>}
    {failed && <p role="alert">تعذر تحميل بعض البيانات. حاول مرة أخرى.</p>}
    {custom ?? (items.length > 0 ? <ul className="divide-y rounded-lg border bg-white">
      {items.map(({ id, label, detail, href, userId, tab, status, reviewGroup }) => <li key={id} className="flex min-w-0 flex-wrap items-start justify-between gap-3 break-words p-4">
        <div className="min-w-0">
          {href ? <Link href={href} className="font-semibold underline">{label}</Link> : <p className="font-semibold">{label}</p>}
          {detail && <p className="mt-1 text-sm text-muted-foreground">{detail}</p>}
        </div>
        {userId && tab && (
          <div className="flex shrink-0 items-center gap-1">
            <AccountStatusControl userId={userId} tab={tab} name={label} status={status} />
            <DeleteUserControl userId={userId} tab={tab} name={label} />
          </div>
        )}
        {reviewGroup && <div className="flex gap-2">
          <form action={reviewGroupSeat.bind(null, id, true)}><Button type="submit">قبول</Button></form>
          <form action={reviewGroupSeat.bind(null, id, false)}><Button type="submit" variant="outline">رفض</Button></form>
        </div>}
      </li>)}
    </ul> : !failed && module !== "approvals" && <p>{module === "search" && term.length < 2
      ? "أدخل حرفين على الأقل للبحث في المقررات المنشورة والمجموعات النشطة." : "لا توجد نتائج مطابقة."}</p>)}
    {(page > 1 || more) && <nav aria-label="صفحات النتائج" className="flex gap-2">
      {page > 1 && <Link className={linkClass} href={pageLink(page - 1)}>السابق</Link>}
      {more && page < 999 && <Link className={linkClass} href={pageLink(page + 1)}>التالي</Link>}
    </nav>}
  </main>;
}
