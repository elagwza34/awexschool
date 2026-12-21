export const parentSections = [
  { id: "overview", href: "/parent", label: "نظرة عامة" },
  { id: "courses", href: "/parent/courses", label: "مقررات الأبناء" },
  { id: "progress", href: "/parent/progress", label: "التقدّم والنشاط" },
  { id: "schedule", href: "/parent/schedule", label: "الجدول الأسبوعي" },
  { id: "attendance", href: "/parent/attendance", label: "الحضور والغياب" },
  {
    id: "assignments",
    href: "/parent/assignments",
    label: "الواجبات والتكليفات",
  },
  { id: "chat", href: "/messages", label: "الشات" },
] as const;

export type ParentSection = (typeof parentSections)[number]["id"];

export const parentNavigation = [
  {id:"overview",href:"/parent",label:"نظرة عامة"},
  {id:"groups",href:"/parent/children",label:"أبنائي"},
  {id:"courses",href:"/parent/courses",label:"المقررات والمجموعات"},
  {id:"remedial",href:"/parent/remedial-classes",label:"فصول التقوية"},
  {id:"sessions",href:"/parent/schedule",label:"الجدول والحصص"},
  {id:"attendance",href:"/parent/attendance",label:"الحضور والغياب"},
  {id:"assignments",href:"/parent/assignments",label:"الامتحانات والواجبات"},
  {id:"progress",href:"/parent/progress",label:"التقارير الأكاديمية"},
  {id:"finance",href:"/finance",label:"الحجز والاشتراكات والمدفوعات"},
  {id:"chat",href:"/messages",label:"المحادثات"},
  {id:"help",href:"/parent/help",label:"المساعدة والدعم"},
  {id:"account",href:"/account?portal=parent",label:"حسابي"},
] as const;
