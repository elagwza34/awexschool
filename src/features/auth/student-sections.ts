export const studentNavigation = [
  { id: "overview", href: "/student", label: "الرئيسية" },
  { id: "courses", href: "/student/courses", label: "مقرراتي" },
  { id: "groups", href: "/student/groups", label: "مجموعاتي" },
  { id: "remedial", href: "/student/remedial-classes", label: "فصول التقوية" },
  { id: "sessions", href: "/student/schedule", label: "الجدول والحصص" },
  { id: "attendance", href: "/student/attendance", label: "الحضور والغياب" },
  { id: "assignments", href: "/student/assessments", label: "الاختبارات والواجبات" },
  { id: "progress", href: "/student/reports", label: "التقارير والتقدم الأكاديمي" },
  { id: "chat", href: "/messages", label: "المحادثات" },
  { id: "help", href: "/student/support", label: "المساعدة والدعم" },
  { id: "booking", href: "/student/subscriptions", label: "الحجز والاشتراكات" },
  { id: "account", href: "/account?portal=student", label: "حسابي" },
] as const;
