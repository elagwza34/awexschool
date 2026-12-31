import { FilterForm } from "@/shared/components/ui/responsive-filters";
﻿import { GuardianExport } from "@/features/reporting/guardian-export";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getAccount,
  ownerClient,
  sessionClient,
} from "@/lib/supabase/server";
import type { ReactNode } from "react";
import { loadEnrollmentLearners } from "@/features/catalog/catalog-data";
import { chooseFamily, familyOverlap } from "@/features/reporting/family-calendar";
import { RoleWeekCalendar } from "./role-week-calendar";
import type { WeekLesson } from "./role-week-calendar";
import { AdminScheduleTabs } from "../admin/components/admin-schedule-tabs";
import { cairoSessionInput } from "../../features/sessions/session-time";

type Role = "admin" | "parent";

type Section =
  | "schedule"
  | "sessions"
  | "finance"
  | "group-requests";

type GroupName = { name: string } | null;
type TeacherName = { full_name: string } | null;

type GroupRequest = {
  id: string;
  status: string;
  fee_minor: number;
  created_at: string;
  expires_at: string;
  reviewed_at: string | null;
  learning_groups: GroupName;
  student: { display_name: string } | null;
};

type TeacherEarning = {
  session_id: string;
  amount_minor: number;
  approved_at: string;
  paid_at: string | null;
  class_sessions: {
    title: string;
    teacher_profiles: TeacherName;
  };
};

type ScheduleSession = {
  id: string;
  group_id: string;
  title: string;
  status: string;
  starts_at: string;
  ends_at: string;
  learning_groups: GroupName;
  teacher_profiles: TeacherName;
};

const labels: Record<Section, string> = {
  schedule: "الجدول الأسبوعي",
  sessions: "الحصص والاجتماعات",
  finance: "المستحقات",
  "group-requests": "طلبات انضمام المجموعات",
};

const statuses: Record<string, string> = {
  scheduled: "مجدولة",
  completed: "مكتملة",
  cancelled: "ملغاة",
  reserved: "محجوز",
  expired: "منتهي",
  paid: "مدفوع",
  approved: "مقبول",
  rejected: "مرفوض",
};

const allowedSections: Record<Role, Section[]> = {
  admin: [
    "schedule",
    "sessions",
    "finance",
    "group-requests",
  ],
  parent: ["schedule", "sessions"],
};

const time = new Intl.DateTimeFormat("ar-EG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Cairo",
});

const money = new Intl.NumberFormat("ar-EG", {
  style: "currency",
  currency: "EGP",
});

export async function LiveOperationsSection({
  role,
  section,
  requestedLearner,
  selectedChildren,
  reviews,
  children,
}: {
  role: Role;
  section: Section;
  selectedChildren?: string | string[];
  requestedLearner?: string | string[];
  reviews?: ReactNode;
  children?: ReactNode;
}) {
  const account = await getAccount();
  const client = ownerClient();

  // ==========================================
  // AUTHENTICATION AND AUTHORIZATION
  // ==========================================

  if (
    !client ||
    !account?.roles.some(
      (item) =>
        item === role ||
        (role === "admin" && item === "owner")
    )
  ) {
    redirect("/account");
  }

  if (!allowedSections[role]?.includes(section)) {
    redirect("/account");
  }

  const allowedRoles =
    role === "admin"
      ? ["admin", "owner"]
      : [role];

  const [profileCheck, roleCheck] = await Promise.all([
    client
      .from("profiles")
      .select("user_id")
      .eq("user_id", account.user.id)
      .eq("status", "active")
      .maybeSingle(),

    client
      .from("account_roles")
      .select("role_code")
      .eq("user_id", account.user.id)
      .in("role_code", allowedRoles),
  ]);

  if (
    profileCheck.error ||
    roleCheck.error ||
    !profileCheck.data ||
    !roleCheck.data?.length
  ) {
    redirect("/account");
  }

  let error = false;
  let unavailableLearner = false;

  let options: {id:string; name:string}[]=[];
  let studentIds: string[] = [];
  const participants = new Map<string,string[]>();
  let overlap=false;
  let slots:import("@/features/reporting/schedule-ics").CalendarSlot[]=[];
  let calendarLessons: WeekLesson[] = [];
  let scheduleToday = "";

  let adminGroups: {
    id: string;
    name: string;
    teacherId: string;
    teacherName: string;
  }[] = [];
  let adminSessions: {
    id: string;
    title: string;
    groupId: string;
    groupName: string;
    teacherId: string;
    teacherName: string;
    starts_at: string;
    ends_at: string;
  }[] = [];

  let rows: {
    id: string;
    title: string;
    details: string;
  }[] = [];

  // ==========================================
  // ADMIN GROUP JOIN REQUESTS
  // ==========================================

  if (
    section === "group-requests" &&
    role === "admin"
  ) {
    const result = await client
      .from("group_join_requests")
      .select(
        `
        id,
        status,
        fee_minor,
        created_at,
        expires_at,
        reviewed_at,
        learning_groups(name),
        student:profiles!group_join_requests_student_id_fkey(display_name)
        `
      )
      .order("created_at", {
        ascending: false,
      })
      .limit(50)
      .overrideTypes<
        GroupRequest[],
        { merge: false }
      >();

    error = !!result.error;

    rows =
      result.data?.map((r) => ({
        id: r.id,

        title:
          [
            r.student?.display_name,
            r.learning_groups?.name,
          ]
            .filter(Boolean)
            .join(" · ") || "طلب انضمام",

        details: [
          statuses[r.status] ?? r.status,

          money.format(r.fee_minor / 100),

          `تقديم الطلب: ${time.format(
            new Date(r.created_at)
          )}`,

          r.reviewed_at
            ? `المراجعة: ${time.format(
                new Date(r.reviewed_at)
              )}`
            : `انتهاء الحجز: ${time.format(
                new Date(r.expires_at)
              )}`,
        ].join(" · "),
      })) ?? [];
  }

  // ==========================================
  // TEACHER AND ADMIN FINANCE
  // ==========================================

  else if (
    section === "finance" &&
    role === "admin"
  ) {
    const query = client
      .from("teacher_earnings")
      .select(
        `
        session_id,
        amount_minor,
        approved_at,
        paid_at,
        class_sessions!inner(
          teacher_id,
          title,
          teacher_profiles(full_name)
        )
        `
      )
      .order("approved_at", {
        ascending: false,
      })
      .order("session_id").limit(50);

    const result = await query.overrideTypes<
      TeacherEarning[],
      { merge: false }
    >();

    error = !!result.error;

    rows =
      result.data?.map((r) => ({
        id: r.session_id,

        title: [
          r.class_sessions.title,
          r.class_sessions.teacher_profiles?.full_name,
        ]
          .filter(Boolean)
          .join(" · "),

        details: [
          money.format(r.amount_minor / 100),

          `الاعتماد: ${time.format(
            new Date(r.approved_at)
          )}`,

          r.paid_at
            ? `الصرف: ${time.format(
                new Date(r.paid_at)
              )}`
            : "في انتظار الصرف",
        ].join(" · "),
      })) ?? [];
  }

  // ==========================================
  // SCHEDULE (weekly calendar view + session management for admin)
  // ==========================================

  else if (section === "schedule") {
    let query = client
      .from("class_sessions")
      .select(
        `
        id,
        group_id,
        title,
        status,
        starts_at,
        ends_at,
        learning_groups(name),
        teacher_profiles(full_name)
        `
      )
      .not("group_id", "is", null)
      .order("starts_at")
      .limit(50);

    const now = new Date();
    scheduleToday = cairoSessionInput(now).slice(0, 10);
    const nextWeek = new Date(now.getTime() + 7 * 86400_000);
    query = query
      .gt("ends_at", now.toISOString())
      .lt("starts_at", nextWeek.toISOString());

    let canReadSessions = true;

    if (role === "parent") {
      const family = await loadEnrollmentLearners(await sessionClient(), account.user.id);
      if (family.state === "ready") {
        options = family.data.filter(row => row.guardian_access == null || row.guardian_access.includes("academic"))
          .map(row => ({id:row.student_id, name:row.profiles.display_name}));
        studentIds = chooseFamily(options.map(row => row.id), requestedLearner, selectedChildren);
        unavailableLearner = (requestedLearner !== undefined || selectedChildren !== undefined) && !studentIds.length;
      } else {
        error = true;
      }
      const memberships =
        !error && studentIds.length
          ? await client
              .from("group_members")
              .select("group_id,student_id")
              .in("student_id", studentIds)
          : null;

      error ||= !!memberships?.error;

      for (const row of memberships?.data ?? []) {
        if (studentIds.includes(row.student_id)) participants.set(row.group_id, [...(participants.get(row.group_id) ?? []), row.student_id]);
      }
      const groupIds = [...participants.keys()];

      if (error || !groupIds.length) {
        canReadSessions = false;
      } else {
        query = query.in("group_id", groupIds);
      }
    }

    if (canReadSessions && !error) {
      const result = await query.overrideTypes<
        ScheduleSession[],
        { merge: false }
      >();

      error = !!result.error;

      slots=(result.data??[]).map(r=>({id:r.id,start:r.starts_at,end:r.ends_at,cancelled:r.status==="cancelled"}));
      overlap = familyOverlap(slots.map((slot,index)=>({...slot,children:participants.get(result.data![index].group_id) ?? []})));
      calendarLessons = (result.data ?? []).map((r) => {
        const localStart = cairoSessionInput(new Date(r.starts_at));
        return {
          id: r.id,
          title: r.title,
          courseId: r.group_id,
          teacherName: r.teacher_profiles?.full_name ?? "مدرس",
          date: localStart.slice(0, 10),
          time: localStart.slice(11, 16),
          duration: Math.max(
            1,
            Math.round(
              (new Date(r.ends_at).getTime() - new Date(r.starts_at).getTime()) /
                1000 /
                60
            ),
          ),
          source: "session-preview" as const,
          status: r.status === "completed" || r.status === "cancelled" ? r.status : "scheduled",
          groupName: role==="parent" ? [
            options.filter(row => participants.get(r.group_id)?.includes(row.id)).map(row=>row.name).join("، "),
            r.learning_groups?.name,
          ].filter(Boolean).join(" · ") : r.learning_groups?.name,
        };
      });
    }

    if (role === "admin") {
      const groupResult = await client
        .from("learning_groups")
        .select(
          "id,name,teacher_id,teacher_profiles(full_name)"
        )
        .eq("active", true)
        .order("name");

      if (!groupResult.error) {
        adminGroups = (groupResult.data ?? []).map((g) => ({
          id: g.id,
          name: g.name,
          teacherId: g.teacher_id,
          teacherName: g.teacher_profiles?.[0]?.full_name ?? "المدرس المعيّن",
        }));
      }

      const sessionResult = await client
        .from("class_sessions")
        .select("id,group_id,title,starts_at,ends_at,learning_groups(name),teacher_profiles(full_name)")
        .eq("status", "scheduled")
        .gt("starts_at", new Date().toISOString())
        .order("starts_at")
        .limit(100);

      if (!sessionResult.error) {
        adminSessions = (sessionResult.data ?? []).map((s) => ({
          id: s.id,
          title: s.title,
          groupId: s.group_id,
          groupName: s.learning_groups?.[0]?.name ?? "",
          teacherId: "",
          teacherName: s.teacher_profiles?.[0]?.full_name ?? "",
          starts_at: s.starts_at,
          ends_at: s.ends_at,
        }));
      }
    }
  }

  // ==========================================
  // USER INTERFACE
  // ==========================================

  const Title = children ? "h2" : "h1";
  const RowTitle = children ? "h3" : "h2";

  return (
    <main
      id="main-content"
      className="dashboard-width space-y-4 py-5 lg:py-6"
    >

      {children}
      <Title
        className={
          children
            ? "text-lg font-bold"
            : "text-2xl font-bold"
        }
      >
        {role === "admin" &&
        section === "finance"
          ? "مستحقات المدرسين"
          : labels[section]}
      </Title>
      {reviews}

      {role==="parent" && section==="schedule" && !error && !!options.length &&
        <><FilterForm keys={["child"]} action="/parent/schedule" className="soft-card space-y-3 p-4">
          <fieldset className="flex flex-wrap gap-3">
            <legend className="font-semibold">تصفية الجدول حسب الأبناء</legend>
            {options.map(row=><label className="flex min-h-11 items-center gap-2" key={row.id}>
              <input type="checkbox" name="child" value={row.id} defaultChecked={studentIds.includes(row.id)}/>{row.name}
            </label>)}
          </fieldset>
          <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">عرض المحدد</button>
          <Link className="inline-flex min-h-11 items-center px-4 underline" href="/parent/schedule">جدول كل الأبناء</Link>
        </FilterForm>
          {overlap && <p role="status">تتزامن حصص لأبناء مختلفين. يمكنك متابعة كل جدول بشكل مستقل.</p>}
        </>}
      {role==="parent"&&section==="schedule"&&!error&&!unavailableLearner&&studentIds.length===1&&
        <GuardianExport events={slots} user={account.user.id} student={studentIds[0]} scope="academic" title="جدول الحصص"
          columns={["الحصة","المجموعة","اليوم","بتوقيت القاهرة","المدة بالدقائق","الحالة"]}
          rows={calendarLessons.map(l=>[l.title,l.groupName??"",l.date,l.time,String(l.duration),statuses[l.status??""]??"—"])}/>}

      {error ? (
        <p
          role="alert"
          className="soft-card p-5"
        >
          تعذّر تحميل البيانات حاليًا.
          برجاء المحاولة مرة أخرى.
        </p>
      ) : unavailableLearner ? (
        <p role="alert" className="soft-card p-4">الطالب المحدد غير متاح لهذا الحساب.</p>
      ) : section === "schedule" ? (
        <>
          {role === "admin" ? (
            <AdminScheduleTabs
              lessons={calendarLessons}
              today={scheduleToday}
              groups={adminGroups}
              sessions={adminSessions}
            />
          ) : (
            <RoleWeekCalendar
              role={role}
              lessons={calendarLessons}
              today={scheduleToday}
              preFiltered
              studentId={account.user.id}
              teacherId={account.user.id}
            />
          )}
        </>
      ) : rows.length ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map((row) => (
            <li
              key={row.id}
              className="soft-card p-4"
            >
              <RowTitle className="font-bold">
                {row.title}
              </RowTitle>

              <p className="mt-1 text-sm text-muted-foreground">
                {row.details}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="soft-card p-5 text-muted-foreground">
          لا توجد سجلات متاحة حاليًا.
        </p>
      )}
    </main>
  );
}
