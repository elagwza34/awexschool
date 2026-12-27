import { AdminTabNav } from "@/dashboards/admin/components/admin-tab-nav";

export const teacherNavLinks = [
  { id: "accounts", href: "/admin/people?tab=teacher", label: "الحسابات والملفات" },
  { id: "videos", href: "/admin/people?tab=requests#videos", label: "الفيديوهات التعريفية" },
  { id: "applications", href: "/admin/people?tab=teacher&view=applications", label: "طلبات التقديم" },
  { id: "reviews", href: "/admin/people?tab=teacher&view=reviews", label: "تعديلات الملف والتخصصات" },
  { id: "cooperation", href: "/admin/people?tab=teacher&view=cooperation", label: "إنهاء التعاون" },
  { id: "finance", href: "/finance?tab=operations", label: "المستحقات" },
] as const;

export function AdminTeachersNav({ active }: { active: (typeof teacherNavLinks)[number]["id"] }) {
  return (
    <header className="space-y-3">
      <h1 className="text-2xl font-bold sm:text-3xl">المدرسين</h1>
      <AdminTabNav label="أقسام إدارة المدرسين" items={teacherNavLinks} active={active} />
    </header>
  );
}