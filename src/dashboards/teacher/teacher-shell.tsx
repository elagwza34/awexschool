"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { LayoutDashboard, LibraryBig, Users, GraduationCap, CalendarDays, ClipboardCheck,
  NotebookPen, ChartNoAxesCombined, Wallet, MessagesSquare, LifeBuoy, UserRound, Menu, X, CalendarPlus } from "lucide-react";
import { teacherNavigation } from "@/features/auth/teacher-sections";
import { studentNavigation } from "@/features/auth/student-sections";
import { parentNavigation } from "@/dashboards/parent/components/parent-navigation";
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
  const interactive = useSyncExternalStore(() => () => {}, () => true, () => false);
  const panel = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const desktop = matchMedia("(min-width:1024px)");
    const close = () => panel.current?.close();
    desktop.addEventListener("change",close);
    return () => desktop.removeEventListener("change",close);
  }, []);
  const menu = <>
    <div className="ts-brand">
      <Link href="/" aria-label="AWEX School، الصفحة الرئيسية" className="flex min-h-11 items-center" onClick={()=>panel.current?.close()}>
        <Image src="/awex-school-emerald.png" alt="AWEX School" width={2172} height={724} className="h-auto w-36" unoptimized/>
      </Link>
      <button aria-label="إغلاق القائمة" className="ms-auto lg:hidden" onClick={()=>panel.current?.close()}><X/></button>
    </div>
    <nav aria-label={"أقسام لوحة " + title}>
    {["المساحة الأكاديمية",parent||student?"الدراسة والمتابعة":"عمليات التدريس","التواصل والخدمات"].map((title,i)=>
      <section key={title}>
        <h2>{title}</h2>
        {navigation.slice(i*4,i*4+4).map(item=>{
          const Icon = icons[item.id];
          return <Link key={item.id} href={href(item)} prefetch={applicantSection?false:undefined} aria-current={active===item?"page":undefined}
            onClick={()=>panel.current?.close()}><Icon size={20} aria-hidden/>{item.label}</Link>;
        })}
      </section>)}
      {parent && teacherAccess && <section><h2>تبديل اللوحة</h2>
        <Link href="/teacher" onClick={()=>panel.current?.close()}><UserRound size={20} aria-hidden/>لوحة المدرس</Link>
      </section>}
      {parentAccess && <section><h2>تبديل اللوحة</h2>
        <Link href="/parent" onClick={()=>panel.current?.close()}><UserRound size={20} aria-hidden/>لوحة ولي الأمر</Link>
      </section>}
    </nav>
  </>;
  return <div className="teacher-shell" dir="rtl">
    <aside className="ts-rail hidden lg:block print:hidden">{menu}</aside>
    <dialog className="ts-rail" aria-label={"قائمة " + title} ref={panel}
      onClick={e=>{if(e.target===e.currentTarget && e.clientX<e.currentTarget.getBoundingClientRect().left) panel.current?.close();}}>
      {menu}
    </dialog>
    <div className="min-w-0 flex-1">
      <header className="ts-bar print:hidden">
        <strong className="me-auto">لوحة {title}</strong>
        {notifications}
        <Link href={parent?"/account?portal=parent":student?"/account?portal=student":applicantSection?"/account/teacher?section=account":"/account?portal=teacher"} className="flex items-center gap-2 sm:border-s sm:ps-4">
          <span className="sr-only">حسابي، </span>
          <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-emerald-50 font-bold text-primary"><UserRound size={22}/></span>
          <span className="max-sm:sr-only max-w-44 truncate text-sm font-bold">{name}</span>
        </Link>
        <button aria-label="فتح القائمة" disabled={!interactive} aria-haspopup="dialog" className="lg:hidden" onClick={()=>{panel.current?.showModal();panel.current?.querySelector("[aria-current]")?.scrollIntoView({block:"nearest"});}}><Menu/></button>
      </header>
      {children}
    </div>
  </div>;
}

export const TeacherShell = AcademicShell;
