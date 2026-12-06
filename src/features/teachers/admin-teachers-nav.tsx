import { AdminTabNav } from "@/dashboards/admin/components/admin-tab-nav";

export const teacherNavLinks = [
  { id: "accounts", href: "/admin/teachers", label: "الحسابات والملفات" },
  { id: "applications", href: "/admin/teacher-applications", label: "طلبات التقديم" },
  { id: "assignments", href: "/admin/teachers?view=assignments", label: "المقررات والمجموعات" },
  { id: "finance", href: "/admin/finance", label: "المستحقات" },
] as const;

export function AdminTeachersNav({ active }: { active: (typeof teacherNavLinks)[number]["id"] }) {
  return (
    <header className="space-y-3">
      <h1 className="text-2xl font-bold sm:text-3xl">المدرسين</h1>
      <AdminTabNav label="أقسام إدارة المدرسين" items={teacherNavLinks} active={active} />
    </header>
  );
}