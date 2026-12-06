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

const RANGE_DAYS: Record<RangeKey, number> = { "7": 7, "30": 30, "90": 90 };

function isoDaysBack(days: number): string[] {
  const today = new Date();
  const labels: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() - offset);
    labels.push(date.toISOString().slice(0, 10));
  }
  return labels;
}

function series(labels: string[], seed: number, scale: number): TrendPoint[] {
  return labels.map((label, index) => {
    const wave = (index * 7 + seed * 13) % 11;
    const value = Math.max(0, Math.round(scale * (0.4 + wave / 20) + (index % 5) * seed));
    return { label, value };
  });
}

function buildChart(range: RangeKey): ChartSeries[] {
  const labels = isoDaysBack(RANGE_DAYS[range]);
  return [
    {
      key: "students",
      label: "الطلاب",
      points: series(labels, 3, 14),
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
      points: series(labels, 5, 9000),
      emptyMessage: "لا توجد مدفوعات مؤكدة خلال الفترة المحددة.",
    },
    {
      key: "groups",
      label: "المجموعات",
      points: series(labels, 7, 3),
      emptyMessage: "لا توجد مجموعات منشأة خلال الفترة المحددة.",
    },
  ];
}

function buildKpis(): KpiCard[] {
  return [
    {
      id: "students",
      title: "إجمالي الطلاب",
      value: "1,240",
      icon: "students",
      href: "/admin/people?tab=student",
      note: "حسابات الطلاب المسجلة",
    },
    {
      id: "teachers",
      title: "إجمالي المعلمين",
      value: "86",
      icon: "teachers",
      href: "/admin/people?tab=teacher",
      note: "حسابات المعلمين",
    },
    {
      id: "pending",
      title: "الطلبات المعلقة",
      value: "12",
      icon: "pending",
      href: "/admin/approvals",
      note: "طلبات تحتاج إجراءً",
    },
    {
      id: "payments",
      title: "إجمالي المدفوعات",
      value: "48,500 جنيه",
      icon: "payments",
      href: "/finance",
      note: "المبالغ المؤكدة",
    },
  ];
}

function buildPending(): PendingRequest[] {
  return [
    {
      id: "teacher-applications",
      title: "اعتماد المعلمين",
      description: "طلبات تدريس بانتظار المراجعة",
      count: 5,
      href: "/admin/teacher-applications?filter=pending",
      tone: "warning",
    },
    {
      id: "enrollments",
      title: "طلبات الالتحاق",
      description: "طلبات اشتراك في المقررات",
      count: 4,
      href: "/admin/catalog?tab=enrollments",
      tone: "warning",
    },
    {
      id: "group-requests",
      title: "طلبات المجموعات",
      description: "طلبات انضمام محجوزة",
      count: 2,
      href: "/admin/group-requests",
      tone: "info",
    },
    {
      id: "content-review",
      title: "مراجعة المحتوى",
      description: "مقررات قيد المراجعة",
      count: 1,
      href: "/admin/catalog?track=all",
      tone: "info",
    },
  ];
}

function buildManagement(range: RangeKey): ManagementCard[] {
  const labels = isoDaysBack(RANGE_DAYS[range]);
  return [
    {
      id: "users",
      title: "المستخدمون والحسابات",
      icon: "users",
      rows: [
        { label: "إجمالي المستخدمين", value: "1,480" },
        { label: "الطلاب", value: "1,240" },
        { label: "المعلمون", value: "86" },
        { label: "المشرفون", value: "9" },
      ],
      href: "/admin/people",
      linkLabel: "إدارة المستخدمين",
    },
    {
      id: "content",
      title: "المحتوى التعليمي",
      icon: "content",
      rows: [
        { label: "إجمالي الدورات", value: "64" },
        { label: "الوحدات التعليمية", value: "312" },
        { label: "الواجبات والتقييمات", value: "128" },
      ],
      href: "/admin/catalog",
      linkLabel: "إدارة المحتوى التعليمي",
    },
    {
      id: "groups",
      title: "المجموعات والحصص",
      icon: "groups",
      rows: [
        { label: "إجمالي المجموعات", value: "58" },
        { label: "إجمالي الحصص", value: "1,920" },
        { label: "الحصص القادمة", value: "34" },
      ],
      href: "/admin/groups",
      linkLabel: "عرض المجموعات والحصص",
    },
    {
      id: "remedial",
      title: "فصول التقوية",
      icon: "remedial",
      rows: [
        { label: "إجمالي فصول التقوية", value: "12" },
        { label: "الفصول النشطة", value: "7" },
        { label: "الطلاب المسجلون", value: "210" },
      ],
      href: "/admin/remedial-classes",
      linkLabel: "عرض فصول التقوية",
    },
    {
      id: "finance",
      title: "المدفوعات والإيرادات",
      icon: "finance",
      wide: true,
      rows: [
        { label: "الإيرادات المؤكدة خلال الفترة", value: "48,500 جنيه" },
        { label: "المدفوعات المكتملة", value: "312" },
        { label: "المدفوعات المعلقة", value: "18" },
      ],
      href: "/reports?domain=finance",
      linkLabel: "عرض التقارير المالية",
      chart: series(labels, 5, 9000),
      chartLabel: "الإيرادات اليومية",
    },
    {
      id: "support",
      title: "الدعم الفني والتنبيهات",
      icon: "support",
      wide: true,
      rows: [
        { label: "تذاكر الدعم المفتوحة", value: "23" },
        { label: "التنبيهات غير المقروءة", value: "4" },
        { label: "المحادثات الجماعية", value: "41" },
      ],
      href: "/admin/service",
      linkLabel: "عرض الدعم والتنبيهات",
    },
  ];
}

function buildActivity(): ActivityItem[] {
  return [
    { id: "a1", description: "طلب تدريس جديد", entity: "سارة أحمد", at: "منذ 12 دقيقة", href: "/admin/teacher-applications" },
    { id: "a2", description: "مجموعة تعليمية جديدة", entity: "الصف الثالث الثانوي", at: "منذ ساعة", href: "/admin/groups" },
    { id: "a3", description: "حساب جديد", entity: "محمد علي", at: "منذ 3 ساعات", href: "/admin/people" },
    { id: "a4", description: "تغيير حالة حساب", entity: "حساب 8f2a1c", at: "أمس", href: "/admin/people" },
    { id: "a5", description: "مقرر منشور", entity: "الرياضيات", at: "أمس", href: "/admin/catalog" },
  ];
}

function buildNotifications(): NotificationItem[] {
  return [
    { id: "n1", text: "طلب تدريس جديد بانتظار مراجعتك", unread: true, at: "منذ 12 دقيقة", href: "/admin/teacher-applications" },
    { id: "n2", text: "تم استلام دفعة جديدة بقيمة 1,200 جنيه", unread: true, at: "منذ ساعة", href: "/finance" },
    { id: "n3", text: "مجموعة جديدة تحتاج اعتمادًا", unread: false, at: "منذ 3 ساعات", href: "/admin/groups" },
    { id: "n4", text: "تذكير: حصص قادمة اليوم", unread: false, at: "أمس", href: "/admin/schedule" },
  ];
}

export function buildFixtureOverview(range: RangeKey): OverviewData {
  return {
    generatedAt: new Date().toISOString().slice(0, 10),
    range,
    canManagePlatform: true,
    financeRestricted: false,
    kpis: buildKpis(),
    pending: buildPending(),
    chart: buildChart(range),
    management: buildManagement(range),
    activity: buildActivity(),
    notifications: buildNotifications(),
    notificationsError: false,
  };
}