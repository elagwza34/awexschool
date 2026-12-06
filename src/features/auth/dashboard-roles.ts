import { legacyChatPaths, messagesPath } from "@/features/messaging/conversation-link";
import { parentSections } from "@/dashboards/parent/components/parent-navigation";
import { studentSections } from "@/dashboards/student/components/student-navigation";
import { teacherSections } from "@/dashboards/teacher/components/teacher-navigation";
import { staffSections } from "@/features/support/staff-data";

export const dashboardRoles = [
  { role: "owner", label: "صلاحيات المالك" },
  { role: "admin", label: "لوحة الإدارة" },
  { role: "manager", label: "لوحة المدير" },
  { role: "support", label: "لوحة الدعم الفني" },
  { role: "customer_service", label: "لوحة خدمة العملاء" },
  { role: "teacher", label: "لوحة المدرس" },
  { role: "parent", label: "لوحة ولي الأمر" },
  { role: "student", label: "لوحة الطالب" },
] as const;

export type DashboardRole = (typeof dashboardRoles)[number]["role"];

export { messagesPath };
const messagesLink = { href: messagesPath, label: "الرسائل" };
type DashboardLink = { href: string; label: string };

export const adminWorkspaceSections = [
  { id: "overview", href: "/admin", label: "نظرة عامة" },
  { id: "content", href: "/admin/catalog", label: "المقررات" },
  { id: "teachers", href: "/admin/teachers", label: "المدرسين" },
  { id: "group-requests", href: "/admin/group-requests", label: "طلبات انضمام المجموعات" },
  { id: "chat", ...messagesLink },
  { id: "schedule", href: "/admin/schedule", label: "الجدول الأسبوعي" },
  { id: "assignments", href: "/admin/assignments", label: "الواجبات والتكليفات" },
  { id: "users", href: "/account", label: "حسابي" },
] as const;

const sections: Partial<Record<DashboardRole, readonly DashboardLink[]>> = {
  manager: staffSections("manager").filter(({ id }) => id === "requests"),
  support: staffSections("support").filter(({ id }) => id !== "overview"),
  teacher: teacherSections.filter(({ id }) => ["profile", "courses", "groups", "sessions", "finance", "schedule", "attendance", "progress", "assignments", "reviews"].includes(id)),
  parent: parentSections.filter(({ id }) => ["courses", "schedule", "attendance", "progress", "assignments"].includes(id)),
  student: studentSections.filter(({ id }) => ["courses", "schedule", "attendance", "progress", "assignments"].includes(id)),
};

export function dashboardLinks(role: DashboardRole) {
  if (role === "owner" || role === "admin") return adminWorkspaceSections;
  if (role === "customer_service") return [...staffSections("customer-service"), messagesLink];
  return [
    { href: `/${role}`, label: "نظرة عامة" },
    ...(sections[role] ?? []),
    ...(["manager", "teacher", "student", "parent"].includes(role)
      ? [{ href: `/${role}/remedial-classes`, label: "فصول التقوية" }] : []),
    role === "student" ? { ...messagesLink, label: "المحادثات" } : messagesLink,
  ];
}

const administrativeGroups = [
  { label: "الإدارة العامة", links: [
    { href: "/admin", label: "نظرة عامة" },
    { href: "/admin/approvals", label: "الطلبات والموافقات" },
    { href: "/admin/people", label: "إدارة المستخدمين" },
  ] },
  { label: "الإدارة التعليمية", links: [
    { href: "/admin/structure", label: "الهيكل التعليمي" },
    { href: "/admin/catalog", label: "المقررات والمحتوى" },
    { href: "/admin/groups", label: "المجموعات التعليمية" },
    { href: "/admin/remedial-classes", label: "فصول التقوية" },
    { href: "/admin/schedule", label: "الحصص والجداول" },
    { href: "/admin/attendance", label: "الحضور والغياب" },
    { href: "/admin/assignments", label: "الواجبات والتكليفات" },
    { href: "/exam-management", label: "الامتحانات والنتائج" },
  ] },
  { label: "الإدارة المالية", links: [
    { href: "/finance", label: "الاشتراكات والمالية" },
  ] },
  { label: "التواصل والعمليات", links: [
    { href: "/messages", label: "المحادثات" },
    { href: "/admin/service", label: "خدمة العملاء والدعم" },
  ] },
  { label: "الرقابة والإدارة", links: [
    { href: "/reports", label: "التقارير والإحصائيات" },
    { href: "/admin/permissions", label: "الفريق والصلاحيات", ownerOnly: true },
    { href: "/admin/integrations", label: "التكاملات", ownerOnly: true },
    { href: "/admin/system", label: "حالة النظام" },
    { href: "/admin/settings", label: "الإعدادات", ownerOnly: true },
  ] },
];

export function adminNavigationDomains(roles: readonly string[]) {
  return administrativeGroups.map(({ label, links }) => ({
    label,
    // Compatibility phase: admin inherits owner-only links; owner still supported.
    links: links.filter((link) => !("ownerOnly" in link) || roles.includes("owner") || roles.includes("admin")),
  }));
}

export const adminRelatedSections: Record<string, string> = {
  "/admin/teacher-applications": "/admin/approvals",
  "/admin/group-requests": "/admin/approvals",
  "/admin/teachers": "/admin/people",
  "/admin/finance": "/finance",
  "/exams": "/exam-management",
  "/account": "/admin/people",
};

export function isAdminWorkspace(path: string) {
  return path === "/account" || path === "/admin" || path.startsWith("/admin/");
}

export const liveDashboardPaths = new Set([
  "/owner",
  ...legacyChatPaths,
  messagesPath,
  "/notifications",
  "/finance",
  "/reports",
  "/exams",
  "/exam-management",
  ...dashboardRoles.flatMap(({ role }) => dashboardLinks(role).map(({ href }) => href)),
  ...administrativeGroups.flatMap(({ links }) => links.map(({ href }) => href)),
  "/admin/search",
  "/customer-service/remedial-classes",
  "/support/remedial-classes",
  "/teacher/session-meeting",
  "/student/session-meeting",
  "/admin/permissions",
  "/admin/settings",
  "/admin/integrations",
  "/admin/teacher-applications",
  "/admin/finance",
]);

export function dashboardFor(roles: readonly string[]) {
  if (roles.includes("owner") || roles.includes("admin")) return "/admin";
  const dashboard = dashboardRoles.find(({ role }) => roles.includes(role));
  return dashboard?.role === "customer_service" ? "/customer-service" : dashboard ? `/${dashboard.role}` : "/account";
}
