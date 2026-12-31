"use client";
import { AcademicShell, TeacherShell } from "@/dashboards/teacher/teacher-shell";

import "@/dashboards/admin/admin-system.css";
import {AdminDialogScope} from "@/shared/components/ui/dialog";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { DashboardBrand, DashboardHeader } from "./dashboard-header";
import { Search, LayoutDashboard, BookOpen, Wallet, MessagesSquare, Settings2 } from "lucide-react";
import { adminNavigationDomains, adminRelatedSections, dashboardLinks, dashboardRoles, isAdminWorkspace, messagesPath, type DashboardRole } from "@/features/auth/dashboard-roles";
import { examDestination } from "@/features/exams/access";
import { MessageShortcut } from "@/features/messaging/message-shortcut";
import { reportingDashboardHref } from "@/features/reporting/activity";
import {DashboardNavigationItem} from "./dashboard-navigation-item";

type NavigationLink = { href: string; label: string };

function portalDomains(role: DashboardRole, links: NavigationLink[]) {
  const home = role === "customer_service" ? "/customer-service" : "/" + role;
  const staff = role === "manager" || role === "support" || role === "customer_service";
  const groups = new Map<string, NavigationLink[]>();
  for (const link of links) {
    const path = link.href.split("?")[0];
    let label = staff ? "الطلبات والنشاط" : "التعليم والمتابعة";
    if (path === home) label = link.label;
    else if (link.href.endsWith("#payments")) label = "المالية";
    else if (path === "/account") label = "الحساب";
    else if (path === "/finance") label = "المالية";
    else if (path === messagesPath) label = "المحادثات";
    else if (path === "/reports") label = "التقارير";
    const group = groups.get(label);
    if (group) group.push(link);
    else groups.set(label, [link]);
  }
  return Array.from(groups, ([label, links]) => ({ label, links }));
}

function AdminHeaderActions() {
  const search = useRef<HTMLDivElement>(null);
  const id = useId();
  const path = usePathname();
  const query = useSearchParams().toString();

  useEffect(() => {
    const desktop = matchMedia("(min-width: 64rem)");
    const close = () => search.current?.hidePopover?.();
    close();
    desktop.addEventListener("change", close);
    window.addEventListener("hashchange", close);
    return () => {
      desktop.removeEventListener("change", close);
      window.removeEventListener("hashchange", close);
    };
  }, [path, query]);

  const form = <form action="/admin/search" className="flex min-w-0 gap-2">
    <input type="search" name="q" aria-label="البحث في الإدارة" placeholder="البحث في الإدارة"
      minLength={2} maxLength={80} required className="min-h-11 min-w-0 flex-1 rounded-md border px-3" />
    <button className="min-h-11 rounded-md bg-primary px-3 text-primary-foreground">بحث</button>
  </form>;
  return <>
    <div className="hidden min-w-0 max-w-md flex-1 lg:block">{form}</div>
    <button type="button" aria-label="البحث في الإدارة" popoverTarget={id}
      className="grid size-11 shrink-0 place-items-center rounded-lg text-primary lg:hidden">
      <Search size={21} aria-hidden />
    </button>
    <div id={id} popover="auto" ref={search}
      onToggle={event => {
        if (event.currentTarget.matches(":popover-open")) event.currentTarget.querySelector("input")?.focus();
      }}
      className="fixed inset-x-3 bottom-auto top-[var(--dashboard-header-height)] mx-auto my-0 w-auto max-w-md rounded-xl border bg-card p-3 text-foreground shadow-lg">
      {form}
    </div>
    <MessageShortcut />
  </>;
}

export function LivePortalNavigation({ name, roles, accountRole, notifications, children }: {
  name: string; roles: readonly string[]; accountRole?: DashboardRole; notifications?: ReactNode; children?: ReactNode;
}) {
  const pathname = usePathname();
  const search = useSearchParams();
  const segment = pathname.split("/")[1];
  const primaryRole = dashboardRoles.find(({ role }) => roles.includes(role))?.role;
  const shared = [messagesPath, "/notifications", "/finance", "/reports", "/exam-management", "/exams"].some(
    (path) => pathname === path || pathname.startsWith(path + "/"),
  );
  const adminWorkspace = roles.includes("admin") &&
    (isAdminWorkspace(pathname) || (shared && primaryRole === "admin"));
  const teacherParent = roles.includes("teacher") && roles.includes("parent");
  const sharedRole = teacherParent && ["/finance","/reports","/exams","/messages"].includes(pathname) ? "parent" : primaryRole;
  const activeRole = adminWorkspace ? "admin" : accountRole ??
    (shared ? sharedRole : segment === "customer-service" ? "customer_service" : segment);
  const current = dashboardRoles.find(({ role }) => role === activeRole && (adminWorkspace || roles.includes(role)));
  if (!current || pathname === "/owner") return children;

  const students = search.getAll("student");
  const student = students.length === 1 && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(students[0])
    ? students[0] : "";
  const sections = dashboardLinks(current.role).map(link =>
    current.role === "parent" && students.length &&
    ["/parent", "/parent/courses", "/parent/progress", "/parent/attendance", "/parent/schedule", "/parent/assignments", "/exams"].includes(link.href)
      ? { ...link, href: link.href + "?student=" + student } : link);
  const exams = examDestination(roles);
  const links = current.role === "student" || current.role === "teacher" ? sections : [...sections,
    ...(children && exams && !sections.some(section => section.href.split("?")[0] === exams)
      ? [{ href: current.role === "parent" && students.length && exams === "/exams" ? exams + "?student=" + student : exams, label: "الاختبارات" }] : []),
    ...(children && !roles.every((role) => role === "support")
      ? [{ href: "/finance", label: "الاشتراكات والمالية" }] : []),
    ...(children ? [{ href: reportingDashboardHref(roles), label: "التقارير" }] : []),
    { href: `/account?portal=${current.role}`, label: "حسابي" },
  ];
  const domains = adminWorkspace ? adminNavigationDomains(roles) : current.role === "teacher"
    ? links.map(link => ({ label: link.label, links: [link] })) : portalDomains(current.role, links);
  const matchingPath = adminWorkspace ? adminRelatedSections[pathname] ?? pathname : pathname;
  const activeLink = domains.flatMap(({ links }) => links).reduce<NavigationLink | undefined>((best, link) => {
    const path = link.href.split("?")[0];
    return (matchingPath === path || (path !== "/admin" && matchingPath.startsWith(path + "/")))
      && path.length > (best?.href.split("?")[0].length ?? 0) ? link : best;
  }, undefined);
  const icons = [LayoutDashboard, BookOpen, Wallet, MessagesSquare, Settings2];
  const sidebarNav = (mobile = false) => <nav aria-label={adminWorkspace && !mobile ? "أقسام الإدارة" : "أقسام لوحة التحكم"} className="space-y-4">
    {domains.map(({ label, links }, index) => {
      const Icon = adminWorkspace ? icons[index] : undefined;
      const foldable=!adminWorkspace&&links.length>1;
      const items=<div className="space-y-0.5">
          {links.map(({href,label})=><DashboardNavigationItem key={href} href={href} label={label}
            active={activeLink?.href===href} roles={roles} role={current.role}/>)}
        </div>;
      return <section key={label} className="space-y-1.5">
        {adminWorkspace && <h2 className="flex items-center gap-2 border-b border-border px-2 pb-2 text-sm font-bold text-muted-foreground">
          {Icon && <Icon size={17} aria-hidden="true" />}{label}
        </h2>}
        {foldable?<details key={pathname+search.toString()} open>
          <summary className="min-h-11 cursor-pointer px-2 py-3 text-sm font-bold text-muted-foreground">{label}</summary>
          {items}
        </details>:items}
      </section>;
    })}
  </nav>;
  const sidebar = <aside className="dashboard-rail fixed inset-y-0 right-0 z-40 hidden w-60 flex-col overflow-y-auto border-l border-border bg-white text-foreground px-3 pb-3 [direction:ltr] print:hidden lg:flex">
    <div className="mb-3 flex h-16 shrink-0 items-center justify-center border-b border-border"><DashboardBrand /></div>
    <div dir="rtl">{sidebarNav()}</div>
  </aside>;

  const header = <DashboardHeader title={current.label} name={name} accountHref="/account"
    roleLabel={adminWorkspace ? "مدير النظام" : current.label.replace(/^لوحة /, "")}
    navigation={<><div className="mb-3 flex h-16 items-center justify-center border-b border-border"><DashboardBrand /></div>{sidebarNav(true)}</>} drawerClassName="dashboard-rail" notifications={notifications}
    actions={adminWorkspace ? <AdminHeaderActions /> : undefined} />;

  if (adminWorkspace) {
    return <AdminDialogScope.Provider value={true}><div className="admin-workspace min-w-0">
      {/* Desktop: fixed sidebar on the far right (RTL) + content with right padding */}
      <div className="w-full lg:pr-60">
        {sidebar}
        <div className="admin-canvas min-w-0 flex-1 [&_.dashboard-width]:mx-0 [&_.dashboard-width]:max-w-none">
          {header}
          {pathname !== "/admin" && <nav aria-label="مسار الصفحة" className="flex flex-wrap gap-2 px-4 pt-4 text-sm sm:px-6 print:hidden">
            <Link href="/admin" className="underline">الإدارة</Link><span aria-hidden="true">/</span>
            <span aria-current="page">{pathname === "/admin/search" ? "البحث" : activeLink?.label ?? "الإدارة"}</span>
          </nav>}
          {children}
        </div>
      </div>
    </div></AdminDialogScope.Provider>;
  }

  if (current.role === "parent") return <AcademicShell parent teacherAccess={teacherParent} learner={students.length?student:undefined} name={name} notifications={notifications}>{children}</AcademicShell>;
  if (current.role === "student") return <AcademicShell student name={name} notifications={notifications}>{children}</AcademicShell>;
  if (current.role === "teacher") return <TeacherShell parentAccess={teacherParent} name={name} notifications={notifications}>{children}</TeacherShell>;

  return <div className="staff-workspace min-w-0 lg:pr-60 [overflow-wrap:anywhere]">
    {sidebar}
    {header}
    {children}
  </div>;
}
