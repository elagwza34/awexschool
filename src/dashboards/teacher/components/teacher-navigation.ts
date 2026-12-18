export const teacherSections = [
  { id: "overview", href: "/teacher", label: "الرئيسية" },
  { id: "courses", href: "/teacher/courses", label: "مقرراتي" },
  { id: "groups", href: "/teacher/groups", label: "مجموعاتي" },
  { id: "remedial", href: "/teacher/remedial-classes", label: "فصول التقوية" },
  { id: "sessions", href: "/teacher/sessions", label: "الجدول والحصص" },
  { id: "attendance", href: "/teacher/attendance", label: "الحضور والغياب" },
  { id: "assignments", href: "/teacher/assignments", label: "الاختبارات والواجبات" },
  { id: "progress", href: "/teacher/progress", label: "تقدم الطلاب" },
  { id: "finance", href: "/teacher/finance", label: "المستحقات" },
  { id: "chat", href: "/messages", label: "المحادثات" },
  { id: "help", href: "/teacher/help", label: "المساعدة" },
  { id: "account", href: "/account?portal=teacher", label: "حسابي" },
] as const;

export type TeacherOverviewSection =
  "overview" | "courses" | "schedule" | "progress" | "reviews";
