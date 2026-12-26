"use client";
import { AcademicShell, TeacherShell } from "@/dashboards/teacher/teacher-shell";

import "@/dashboards/admin/admin-system.css";
import {AdminDialogScope} from "@/shared/components/ui/dialog";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { LayoutDashboard, BookOpen, Wallet, MessagesSquare, Settings2 } from "lucide-react";
import { adminNavigationDomains, adminRelatedSections, dashboardLinks, dashboardRoles, isAdminWorkspace, messagesPath, type DashboardRole } from "@/features/auth/dashboard-roles";
import { examDestination } from "@/features/exams/access";
import { MessageShortcut } from "@/features/messaging/message-shortcut";
import { reportingDashboardHref } from "@/features/reporting/activity";
import { Brand } from "@/shared/components/shared";
import { cn } from "@/shared/utils/class-names";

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

function MobileDashboardNavigation({ links, active, allWidths }: { links: NavigationLink[]; active?: string; allWidths?: boolean }) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    if (nav.current?.getClientRects().length) {
      nav.current.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [active]);
  return <nav ref={nav} aria-label="أقسام لوحة التحكم"
    className={cn("flex min-w-0 max-w-full gap-3 overflow-x-auto whitespace-nowrap px-3 py-2 [scrollbar-width:none]",
      allWidths ? "dashboard-width" : "lg:hidden")}>
    {links.map(({ href, label }) => <Link key={href} href={href}
      aria-current={href === active ? "page" : undefined}
      className={cn("inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm font-semibold focus-visible:outline-2",
        href === active && "bg-accent text-primary")}>{label}</Link>)}
  </nav>;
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
  const activeDomain = domains.find(({ links }) => links.some((link) => link === activeLink)) ?? domains[0];

  if (adminWorkspace) {
    const icons = [LayoutDashboard, BookOpen, Wallet, MessagesSquare, Settings2];
    const sidebarNav = <nav aria-label="أقسام الإدارة" className="space-y-4">
      {domains.map(({ label, links }, index) => {
        const Icon = icons[index];
        return <section key={label} className="space-y-1.5">
          <h2 className="flex items-center gap-2 border-b border-white/10 px-2 pb-2 text-sm font-bold text-[#a7d8c4]">
            <Icon size={17} aria-hidden="true" />{label}
          </h2>
          <div className="mr-3 space-y-0.5 pr-2">
            {links.map(({ href, label }) => <Link key={href} href={href}
              aria-current={activeLink?.href === href ? "page" : undefined}
              className={cn("flex min-h-11 items-center rounded-md px-3 text-sm text-[#d7efe6] hover:bg-white/10 hover:text-white",
                activeLink?.href === href && "bg-[#047857] font-bold text-white hover:bg-[#047857]")}>{label}</Link>)}
          </div>
        </section>;
      })}
    </nav>;
    const adminInitials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join(" ");
    const searchBar = <div className="order-last flex min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-56 items-center gap-2">
      <form action="/admin/search" className="flex min-w-0 flex-1 gap-2">
        <input type="search" name="q" aria-label="البحث في الإدارة" placeholder="البحث في الإدارة"
          minLength={2} maxLength={80} required className="min-h-11 min-w-0 flex-1 rounded-md border px-3" />
        <button className="min-h-11 rounded-md bg-primary px-3 text-primary-foreground">بحث</button>
      </form>
    </div>;
    return <AdminDialogScope.Provider value={true}><div className="admin-workspace min-w-0">
      {/* Desktop: fixed sidebar on the far right (RTL) + content with right padding */}
      <div className="w-full lg:pr-60">
        <aside className="fixed inset-y-0 right-0 z-40 hidden w-60 flex-col overflow-y-auto border-l border-[#0b3b2e] bg-gradient-to-b from-[#064e3b] to-[#053b2d] p-3 [direction:ltr] print:hidden lg:flex">
          <div className="mb-3 border-b border-white/10 px-2 pb-3"><span className="inline-flex px-3 py-1"><Brand /></span></div>
          <div dir="rtl">{sidebarNav}</div>
        </aside>
        <div className="admin-canvas min-w-0 flex-1 [&_.dashboard-width]:mx-0 [&_.dashboard-width]:max-w-none">
          {/* Sticky search bar (stays at top on scroll) */}
          <div className="sticky top-0 z-20 border-b bg-white print:hidden">
            <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-2 sm:px-6">
              {searchBar}
              <MessageShortcut />
              {notifications}
              <div className="flex items-center gap-2 border-s ps-2">
                <Link href="/account" aria-label="حسابي"
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-primary"
                >
                  {adminInitials}
                </Link>
                <span className="hidden min-w-0 flex-col leading-tight sm:flex">
                  <Link href="/account" className="max-w-32 truncate text-sm font-semibold hover:text-primary">
                    {name}
                  </Link>
                  <span className="text-[11px] text-muted-foreground">مدير النظام</span>
                </span>
              </div>
            </div>
          </div>
          <MobileDashboardNavigation links={domains.flatMap(domain => domain.links)} active={activeLink?.href} />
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

  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join(" ");
  return <div className="min-w-0">
    <div className="border-b bg-white">
      <div className="dashboard-width flex min-h-16 flex-wrap items-center justify-between gap-3 py-2">
        <p className="min-w-0 break-words text-base font-bold">{current.label}</p>
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-primary" aria-hidden="true">{initials}</span>
          <Link href="/account" className="break-words text-sm font-semibold">{name}</Link>
          {notifications}
        </div>
      </div>
    </div>

    <MobileDashboardNavigation links={links} active={activeLink?.href} />
    <div className="hidden border-b bg-white lg:block">
      <nav aria-label="أقسام لوحة التحكم" className="dashboard-width flex flex-wrap items-start gap-4 py-3">
        {domains.map((domain) => (
          <Link key={domain.label} href={domain.links[0].href}
            aria-current={domain === activeDomain ? "location" : undefined}
            className={cn("inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold hover:bg-secondary focus-visible:outline-2",
              domain === activeDomain && "bg-accent text-primary")}>{domain.label}</Link>
        ))}
      </nav>
    </div>
    {activeDomain && activeDomain.links.length > 1 && (
      <div className="hidden border-b bg-white lg:block">
        <nav aria-label={activeDomain.label} className="dashboard-width flex flex-wrap gap-x-4">
          {activeDomain.links.map(({ href, label }) => {
            const active = activeLink?.href === href;
            return <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-semibold hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-[-2px]",
                active ? "border-primary text-primary" : "border-transparent text-muted-foreground")}>{label}</Link>;
          })}
        </nav>
      </div>
    )}
    {children}
  </div>;
}
