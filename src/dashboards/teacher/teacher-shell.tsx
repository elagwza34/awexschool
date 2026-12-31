"use client";

import {DashboardNavigationItem} from "@/shared/components/layout/dashboard-navigation-item";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";
import { LayoutDashboard, LibraryBig, Users, GraduationCap, CalendarDays, ClipboardCheck,
  NotebookPen, ChartNoAxesCombined, Wallet, MessagesSquare, LifeBuoy, UserRound, CalendarPlus } from "lucide-react";
import { teacherNavigation } from "@/features/auth/teacher-sections";
import { studentNavigation } from "@/features/auth/student-sections";
import { parentNavigation } from "@/dashboards/parent/components/parent-navigation";
import { DashboardBrand, DashboardHeader } from "@/shared/components/layout/dashboard-header";
import "./teacher.css";

const icons = { booking: CalendarPlus, overview: LayoutDashboard, courses: LibraryBig, groups: Users, remedial: GraduationCap,
  sessions: CalendarDays, attendance: ClipboardCheck, assignments: NotebookPen, progress: ChartNoAxesCombined,
  finance: Wallet, chat: MessagesSquare, help: LifeBuoy, account: UserRound };

export function AcademicShell({parent=false,teacherAccess,learner,student = false, name, notifications, children, applicantSection, parentAccess}: {
  parent?:boolean; teacherAccess?:boolean; learner?:string;
  parentAccess?: boolean;
  student?: boolean; applicantSection?:typeof teacherNavigation[number]["id"]; name: string; notifications: ReactNode; children: ReactNode;
}) {
  const navigation = parent ? parentNavigation : student ? studentNavigation : teacherNavigation;
  const title = parent ? "ولي الأمر" : student ? "الطالب" : "المدرس";
  const pathname = usePathname();
  const path = parent && pathname==="/exams" ? "/parent/assignments" : student && (pathname === "/exams" || pathname.startsWith("/exams/")) ? "/student/assessments" : pathname;
  const href=(item:typeof navigation[number])=>applicantSection?
    (item.id==="overview"?"/account/teacher":"/account/teacher?section="+item.id):parent && learner!==undefined && ["overview","courses","sessions","attendance","assignments","progress"].includes(item.id)
      ? item.href+"?student="+encodeURIComponent(learner) : item.href;
  const active = applicantSection?teacherNavigation.find(item=>item.id===applicantSection):navigation.findLast(item => path === item.href.split("?")[0] || path.startsWith(item.href+"/"));
  const menu = <>
    <div className="ts-brand"><DashboardBrand /></div>
    <nav aria-label={"أقسام لوحة " + title}>
    {["المساحة الأكاديمية",parent||student?"الدراسة والمتابعة":"عمليات التدريس","التواصل والخدمات"].map((title,i)=>
      <section key={title}>
        <h2>{title}</h2>
        {navigation.slice(i*4,i*4+4).map(item=>{
          const Icon = icons[item.id];
          return <DashboardNavigationItem key={item.id} href={href(item)} label={item.label} active={active===item}
            role={applicantSection?"applicant":parent?"parent":student?"student":"teacher"} icon={<Icon size={20} aria-hidden/>}/>;
        })}
      </section>)}
      {parent && teacherAccess && <section><h2>تبديل اللوحة</h2>
        <Link href="/teacher"><UserRound size={20} aria-hidden/>لوحة المدرس</Link>
      </section>}
      {parentAccess && <section><h2>تبديل اللوحة</h2>
        <Link href="/parent"><UserRound size={20} aria-hidden/>لوحة ولي الأمر</Link>
      </section>}
    </nav>
  </>;
  return <div className="teacher-shell" dir="rtl">
    <aside className="ts-rail hidden lg:block print:hidden">{menu}</aside>
    <div className="min-w-0 flex-1">
      <DashboardHeader title={"لوحة " + title} roleLabel={title} name={name}
        accountHref={parent ? "/account?portal=parent" : student ? "/account?portal=student" :
          applicantSection ? "/account/teacher?section=account" : "/account?portal=teacher"}
        navigation={menu} drawerClassName="ts-rail" notifications={notifications} />
      {children}
    </div>
  </div>;
}

export const TeacherShell = AcademicShell;
