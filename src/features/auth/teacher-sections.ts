export const teacherNavigation = [
  { id: "overview", href: "/teacher", label: "الرئيسية" },
  { id: "courses", href: "/teacher/courses", label: "مقرراتي" },
  { id: "groups", href: "/teacher/groups", label: "مجموعاتي" },
  { id: "remedial", href: "/teacher/remedial-classes", label: "فصول التقوية" },
  { id: "sessions", href: "/teacher/sessions", label: "الجدول والحصص" },
  { id: "attendance", href: "/teacher/attendance", label: "الحضور والغياب" },
  { id: "assignments", href: "/teacher/assignments", label: "الاختبارات والواجبات" },
  { id: "progress", href: "/teacher/progress", label: "تقدم الطلاب" },
  { id: "finance", href: "/teacher/finance", label: "المستحقات المالية" },
  { id: "chat", href: "/teacher/inbox", label: "المحادثات" },
  { id: "help", href: "/teacher/help", label: "المساعدة والدعم" },
  { id: "account", href: "/account?portal=teacher", label: "حسابي" },
] as const;

export const teacherPagePermissions = new Set(teacherNavigation.map(({ id }) => "page:" + id));
