export const dashboardRoles = [
  { role: "admin", label: "الإدارة" },
  { role: "manager", label: "لوحة المدير" },
  { role: "support", label: "لوحة دعم العملاء" },
  { role: "customer_service", label: "لوحة خدمة العملاء" },
  { role: "teacher", label: "لوحة المدرس" },
  { role: "parent", label: "لوحة ولي الأمر" },
  { role: "student", label: "لوحة الطالب" },
] as const;

export function applicationRole(code: string) {
  return dashboardRoles.some(entry => entry.role === code);
}
