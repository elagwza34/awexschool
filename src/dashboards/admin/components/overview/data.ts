import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  cairoDateMinusDays,
  cairoToday,
  formatCount,
  formatMinorCurrency,
  formatShortDate,
  relativeTime,
} from "./format";
import type {
  ActivityItem,
  ChartSeries,
  KpiCard,
  ManagementCard,
  NotificationItem,
  OverviewData,
  PendingRequest,
  RangeKey,
  TrendPoint,
} from "./types";

type Account = { user: { id: string }; name: string; roles: string[] };
type ReportRow = { day: string; metric: string; amount: string };

const RANGE_DAYS: Record<RangeKey, number> = { "7": 7, "30": 30, "90": 90 };

function parseRange(value: string | undefined): RangeKey {
  return value === "7" || value === "90" ? value : "30";
}

async function count(
  client: SupabaseClient,
  table: string,
  filters: Record<string, string | boolean> = {},
): Promise<number | null> {
  let query = client.from(table).select("*", { head: true, count: "exact" });
  for (const [column, value] of Object.entries(filters)) {
    query = query.eq(column, value);
  }
  const { count: total, error } = await query;
  if (error) {
    console.error(`[Admin Overview] ${table}:`, error.message);
    return null;
  }
  return total ?? null;
}

async function sumMinor(
  client: SupabaseClient,
  table: string,
  status: string,
): Promise<number | null> {
  const { data, error } = await client
    .from(table)
    .select("amount_minor")
    .eq("status", status);
  if (error) {
    console.error(`[Admin Overview] ${table} sum:`, error.message);
    return null;
  }
  return (data ?? []).reduce(
    (sum, row) => sum + Number((row as { amount_minor: number }).amount_minor),
    0,
  );
}

function seriesFrom(rows: ReportRow[], metric: string): TrendPoint[] {
  return rows
    .filter((row) => row.metric === metric)
    .map((row) => ({ label: row.day, value: Number(row.amount) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function buildChart(rows: ReportRow[]): ChartSeries[] {
  const payments = seriesFrom(rows, "finance_net_collections");
  return [
    {
      key: "students",
      label: "الطلاب",
      points: seriesFrom(rows, "enrollments_created"),
      emptyMessage: "لا توجد تسجيلات جديدة خلال الفترة المحددة.",
    },
    {
      key: "teachers",
      label: "المعلمون",
      points: [],
      emptyMessage: "لا تتوفر سلسلة يومية للمدرسين في هذه الفترة.",
    },
    {
      key: "payments",
      label: "المدفوعات",
      points: payments,
      emptyMessage: "لا توجد مدفوعات مؤكدة خلال الفترة المحددة.",
    },
    {
      key: "groups",
      label: "المجموعات",
      points: seriesFrom(rows, "groups_created"),
      emptyMessage: "لا توجد مجموعات منشأة خلال الفترة المحددة.",
    },
  ];
}

function buildKpis(input: {
  students: number | null;
  teachers: number | null;
  pending: number | null;
  paymentsMinor: number | null;
}): KpiCard[] {
  return [
    {
      id: "students",
      title: "إجمالي الطلاب",
      value: formatCount(input.students),
      icon: "students",
      href: "/admin/people?tab=student",
      note: "حسابات الطلاب المسجلة",
    },
    {
      id: "teachers",
      title: "إجمالي المعلمين",
      value: formatCount(input.teachers),
      icon: "teachers",
      href: "/admin/people?tab=teacher",
      note: "حسابات المعلمين",
    },
    {
      id: "pending",
      title: "الطلبات المعلقة",
      value: formatCount(input.pending),
      icon: "pending",
      href: "/admin/approvals",
      note: "طلبات تحتاج إجراءً",
    },
    {
      id: "payments",
      title: "إجمالي المدفوعات",
      value: formatMinorCurrency(input.paymentsMinor),
      icon: "payments",
      href: "/finance",
      note: "المبالغ المؤكدة",
    },
  ];
}

function buildPending(input: {
  teachers: number | null;
  enrollments: number | null;
  groups: number | null;
  content: number | null;
}): PendingRequest[] {
  return [
    {
      id: "teacher-applications",
      title: "اعتماد المعلمين",
      description: "طلبات تدريس بانتظار المراجعة",
      count: input.teachers,
      href: "/admin/teacher-applications?filter=pending",
      tone: "warning",
    },
    {
      id: "enrollments",
      title: "طلبات الالتحاق",
      description: "طلبات اشتراك في المقررات",
      count: input.enrollments,
      href: "/admin/catalog?tab=enrollments",
      tone: "warning",
    },
    {
      id: "group-requests",
      title: "طلبات المجموعات",
      description: "طلبات انضمام محجوزة",
      count: input.groups,
      href: "/admin/group-requests",
      tone: "info",
    },
    {
      id: "content-review",
      title: "مراجعة المحتوى",
      description: "مقررات قيد المراجعة",
      count: input.content,
      href: "/admin/catalog?track=all",
      tone: "info",
    },
  ];
}

function buildManagement(input: {
  totalProfiles: number | null;
  students: number | null;
  teachers: number | null;
  admins: number | null;
  courses: number | null;
  units: number | null;
  assignments: number | null;
  groups: number | null;
  sessions: number | null;
  upcoming: number | null;
  remedial: number | null;
  remedialActive: number | null;
  remedialMembers: number | null;
  periodRevenueMinor: number | null;
  completedPayments: number | null;
  pendingPayments: number | null;
  supportOpen: number | null;
  unreadNotifications: number | null;
  chatThreads: number | null;
  paymentsChart: TrendPoint[];
  canManagePlatform: boolean;
}): ManagementCard[] {
  const cards: ManagementCard[] = [
    {
      id: "users",
      title: "المستخدمون والحسابات",
      icon: "users",
      rows: [
        { label: "إجمالي المستخدمين", value: formatCount(input.totalProfiles) },
        { label: "الطلاب", value: formatCount(input.students) },
        { label: "المعلمون", value: formatCount(input.teachers) },
        { label: "المشرفون", value: formatCount(input.admins) },
      ],
      href: "/admin/people",
      linkLabel: "إدارة المستخدمين",
    },
    {
      id: "content",
      title: "المحتوى التعليمي",
      icon: "content",
      rows: [
        { label: "إجمالي الدورات", value: formatCount(input.courses) },
        { label: "الوحدات التعليمية", value: formatCount(input.units) },
        { label: "الواجبات والتقييمات", value: formatCount(input.assignments) },
      ],
      href: "/admin/catalog",
      linkLabel: "إدارة المحتوى التعليمي",
    },
    {
      id: "groups",
      title: "المجموعات والحصص",
      icon: "groups",
      rows: [
        { label: "إجمالي المجموعات", value: formatCount(input.groups) },
        { label: "إجمالي الحصص", value: formatCount(input.sessions) },
        { label: "الحصص القادمة", value: formatCount(input.upcoming) },
      ],
      href: "/admin/groups",
      linkLabel: "عرض المجموعات والحصص",
    },
    {
      id: "remedial",
      title: "فصول التقوية",
      icon: "remedial",
      rows: [
        { label: "إجمالي فصول التقوية", value: formatCount(input.remedial) },
        { label: "الفصول النشطة", value: formatCount(input.remedialActive) },
        { label: "الطلاب المسجلون", value: formatCount(input.remedialMembers) },
      ],
      href: "/admin/remedial-classes",
      linkLabel: "عرض فصول التقوية",
    },
  ];

  if (input.canManagePlatform) {
    cards.push({
      id: "finance",
      title: "المدفوعات والإيرادات",
      icon: "finance",
      wide: true,
      rows: [
        { label: "الإيرادات المؤكدة خلال الفترة", value: formatMinorCurrency(input.periodRevenueMinor) },
        { label: "المدفوعات المكتملة", value: formatCount(input.completedPayments) },
        { label: "المدفوعات المعلقة", value: formatCount(input.pendingPayments) },
      ],
      href: "/reports?domain=finance",
      linkLabel: "عرض التقارير المالية",
      chart: input.paymentsChart,
      chartLabel: "الإيرادات اليومية",
    });
  }

  cards.push({
    id: "support",
    title: "الدعم الفني والتنبيهات",
    icon: "support",
    wide: true,
    rows: [
      { label: "تذاكر الدعم المفتوحة", value: formatCount(input.supportOpen) },
      { label: "التنبيهات غير المقروءة", value: formatCount(input.unreadNotifications) },
      { label: "المحادثات الجماعية", value: formatCount(input.chatThreads) },
    ],
    href: "/admin/service",
    linkLabel: "عرض الدعم والتنبيهات",
  });

  return cards;
}

async function loadActivity(client: SupabaseClient): Promise<ActivityItem[]> {
  const [admin, teachers, groups, profiles] = await Promise.all([
    client.from("owner_account_activity").select("id,kind,account_id,created_at").order("created_at", { ascending: false }).limit(4),
    client.from("teacher_applications").select("id,full_name,created_at").order("created_at", { ascending: false }).limit(3),
    client.from("learning_groups").select("id,name,created_at").order("created_at", { ascending: false }).limit(3),
    client.from("profiles").select("user_id,display_name,created_at").order("created_at", { ascending: false }).limit(3),
  ]);

  const kindLabels: Record<string, string> = {
    status: "تغيير حالة حساب",
    staff_role: "تغيير دور إداري",
  };

  const items: ActivityItem[] = [];
  for (const row of admin.data ?? []) {
    const record = row as { id: string; kind: string; account_id: string | null; created_at: string };
    items.push({
      id: `admin-${record.id}`,
      description: kindLabels[record.kind] ?? "عملية إدارية",
      entity: record.account_id ? `حساب ${record.account_id.slice(0, 8)}` : "منصة",
      at: record.created_at,
      href: "/admin/people",
    });
  }
  for (const row of teachers.data ?? []) {
    const record = row as { id: string; full_name: string; created_at: string };
    items.push({
      id: `teacher-${record.id}`,
      description: "طلب تدريس جديد",
      entity: record.full_name,
      at: record.created_at,
      href: "/admin/teacher-applications",
    });
  }
  for (const row of groups.data ?? []) {
    const record = row as { id: string; name: string; created_at: string };
    items.push({
      id: `group-${record.id}`,
      description: "مجموعة تعليمية جديدة",
      entity: record.name,
      at: record.created_at,
      href: `/admin/groups?group=${record.id}`,
    });
  }
  for (const row of profiles.data ?? []) {
    const record = row as { user_id: string; display_name: string; created_at: string };
    items.push({
      id: `profile-${record.user_id}`,
      description: "حساب جديد",
      entity: record.display_name,
      at: record.created_at,
      href: "/admin/people",
    });
  }

  return items
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 5)
    .map((item) => ({ ...item, at: relativeTime(item.at) || formatShortDate(item.at) }));
}

async function loadNotifications(
  client: SupabaseClient,
  accountId: string,
): Promise<NotificationItem[] | null> {
  const { data, error } = await client
    .from("in_app_notifications")
    .select("id,detail,created_at,read_at,thread_id")
    .eq("recipient_id", accountId)
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) {
    console.error("[Admin Overview] notifications:", error.message);
    return null;
  }
  return (data ?? []).map((row) => {
    const record = row as {
      id: string;
      detail: string | null;
      created_at: string;
      read_at: string | null;
      thread_id: string | null;
    };
    return {
      id: record.id,
      text: record.detail?.trim() || "تنبيه جديد",
      unread: record.read_at === null,
      at: relativeTime(record.created_at) || formatShortDate(record.created_at),
      href: record.thread_id ? `/messages?thread=${record.thread_id}` : "/notifications",
    };
  });
}

export async function loadAdminOverview(input: {
  account: Account;
  owner: SupabaseClient;
  session: SupabaseClient | null;
  range: string | undefined;
  canManagePlatform: boolean;
}): Promise<OverviewData> {
  const { account, owner, session } = input;
  const range = parseRange(input.range);
  const days = RANGE_DAYS[range];
  const today = cairoToday();
  const from = cairoDateMinusDays(today, days);
  const canManagePlatform = input.canManagePlatform;

  const [
    totalProfiles,
    students,
    teachers,
    admins,
    pendingEnrollments,
    pendingTeachers,
    pendingGroups,
    courses,
    coursesReview,
    units,
    assignments,
    groups,
    sessions,
    upcoming,
    remedial,
    remedialActive,
    remedialMembers,
    completedPayments,
    pendingPayments,
    supportNew,
    supportInProgress,
    chatThreads,
    paymentsMinor,
    reportResult,
    notifications,
    activity,
  ] = await Promise.all([
    count(owner, "profiles"),
    count(owner, "account_roles", { role_code: "student" }),
    count(owner, "account_roles", { role_code: "teacher" }),
    count(owner, "account_roles", { role_code: "admin" }),
    count(owner, "course_enrollments", { status: "pending" }),
    count(owner, "teacher_applications", { status: "pending" }),
    count(owner, "group_join_requests", { status: "reserved" }),
    count(owner, "courses"),
    count(owner, "courses", { status: "review" }),
    count(owner, "course_units"),
    count(owner, "course_assignments"),
    count(owner, "learning_groups"),
    count(owner, "class_sessions"),
    count(owner, "class_sessions", { status: "scheduled" }),
    count(owner, "remedial_classes"),
    count(owner, "remedial_classes", { status: "active" }),
    count(owner, "remedial_memberships"),
    count(owner, "group_payments", { status: "succeeded" }),
    count(owner, "group_payments", { status: "pending" }),
    count(owner, "support_requests", { status: "new" }),
    count(owner, "support_requests", { status: "in-progress" }),
    count(owner, "chat_threads"),
    canManagePlatform ? sumMinor(owner, "group_payments", "succeeded") : Promise.resolve(null),
    session
      ? session.rpc("reporting_activity", { p_from: from, p_until: today })
      : Promise.resolve(null),
    session
      ? loadNotifications(session, account.user.id)
      : Promise.resolve(null as NotificationItem[] | null),
    loadActivity(owner),
  ]);

  const supportOpen =
    supportNew === null || supportInProgress === null ? null : supportNew + supportInProgress;

  const reportFailed = !session || Boolean(reportResult?.error);
  if (reportResult?.error) {
    console.error("[Admin Overview] reporting_activity:", reportResult.error.message);
  }
  const reportRows: ReportRow[] =
    !reportFailed && Array.isArray(reportResult?.data)
      ? (reportResult.data as ReportRow[])
      : [];

  const pendingTotal =
    pendingEnrollments === null || pendingTeachers === null || pendingGroups === null
      ? null
      : pendingEnrollments + pendingTeachers + pendingGroups;

  const periodRevenueMinor = reportFailed
    ? null
    : reportRows
        .filter((row) => row.metric === "finance_net_collections")
        .reduce((sum, row) => sum + Number(row.amount), 0);

  const unreadNotifications =
    notifications === null
      ? null
      : notifications.filter((item) => item.unread).length;
  const notificationsError = notifications === null;

  return {
    generatedAt: today,
    range,
    canManagePlatform,
    financeRestricted: !canManagePlatform,
    kpis: buildKpis({
      students,
      teachers,
      pending: pendingTotal,
      paymentsMinor,
    }),
    pending: buildPending({
      teachers: pendingTeachers,
      enrollments: pendingEnrollments,
      groups: pendingGroups,
      content: coursesReview,
    }),
    chart: buildChart(reportRows),
    management: buildManagement({
      totalProfiles,
      students,
      teachers,
      admins,
      courses,
      units,
      assignments,
      groups,
      sessions,
      upcoming,
      remedial,
      remedialActive,
      remedialMembers,
      periodRevenueMinor: canManagePlatform ? periodRevenueMinor : null,
      completedPayments,
      pendingPayments,
      supportOpen,
      unreadNotifications,
      chatThreads,
      paymentsChart: seriesFrom(reportRows, "finance_net_collections"),
      canManagePlatform,
    }),
    activity,
    notifications: notifications ?? [],
    notificationsError,
  };
}