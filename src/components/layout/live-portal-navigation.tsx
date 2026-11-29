"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { adminNavigationDomains, dashboardLinks, dashboardRoles, isAdminWorkspace, messagesPath, type DashboardRole } from "@/features/auth/dashboard-roles";
import { reportingDashboardHref } from "@/features/reporting/activity";
import { cn } from "@/lib/utils";

export function LivePortalNavigation({ name, roles, accountRole, children }: {
  name: string; roles: readonly string[]; accountRole?: DashboardRole; children?: ReactNode;
}) {
  const pathname = usePathname();
  const tabStrip = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = tabStrip.current;
    if (nav && nav.scrollWidth > nav.clientWidth) {
      nav.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [pathname]);
  const segment = pathname.split("/")[1];
  const primaryRole = dashboardRoles.find(({ role }) => roles.includes(role))?.role;
  const shared = [messagesPath, "/notifications", "/finance", "/reports", "/exam-management", "/exams"].some(
    (path) => pathname === path || pathname.startsWith(path + "/"),
  );
  const adminWorkspace = (roles.includes("owner") || roles.includes("admin")) &&
    (isAdminWorkspace(pathname) || (shared && (primaryRole === "owner" || primaryRole === "admin")));
  const activeRole = adminWorkspace ? "admin" : accountRole ??
    (shared ? primaryRole : segment === "customer-service" ? "customer_service" : segment);
  const current = dashboardRoles.find(({ role }) => role === activeRole && (adminWorkspace || roles.includes(role)));
  if (!current || pathname === "/owner") return children;

  const sections = dashboardLinks(current.role);
  const links = [...sections,
    ...(children && roles.some((role) => ["student", "parent", "teacher", "admin", "owner", "manager"].includes(role))
      ? [{ href: "/exams", label: "الاختبارات" }] : []),
    ...(children && !roles.every((role) => role === "support")
      ? [{ href: "/finance", label: "الاشتراكات والمالية" }] : []),
    ...(children ? [{ href: reportingDashboardHref(roles), label: "التقارير" },
      { href: "/notifications", label: "الإشعارات" }] : []),
    { href: `/account?portal=${current.role}`, label: "حسابي" },
  ];
  const activePath = pathname.startsWith("/exams/") ? "/exams" : pathname;
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join(" ");
  return <div className="min-w-0 pt-24">
    <div className="border-b bg-white">
      <div className="dashboard-width flex min-h-16 flex-wrap items-center justify-between gap-3 py-2">
        <p className="min-w-0 break-words text-base font-bold">{current.label}</p>
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-primary" aria-hidden="true">{initials}</span>
          <p className="break-words text-sm font-semibold">{name}</p>
        </div>
      </div>
    </div>
    {adminWorkspace ? <div className={cn("dashboard-width gap-4 lg:items-start", children && "lg:grid lg:grid-cols-[minmax(12rem,15rem)_minmax(0,1fr)]")}>
      <nav aria-label="أقسام الإدارة" className={cn("grid gap-2 py-3 sm:grid-cols-2", children ? "lg:grid-cols-1" : "lg:grid-cols-4")}>
        {adminNavigationDomains(roles).map(({ label, links }) => {
          const active = links.some(({ href }) => activePath === href);
          return <details key={`${label}:${activePath}`} open={active || undefined} className="min-w-0 rounded-lg border px-3">
            <summary className="min-h-11 cursor-pointer content-center text-sm font-bold focus-visible:outline-2">{label}</summary>
            <ul className="mb-2 grid gap-1">
              {links.map(({ href, label: linkLabel }) => <li key={href}>
                <Link href={href} aria-current={activePath === href ? "page" : undefined}
                  className={cn("flex min-h-11 items-center rounded-md px-2 text-sm hover:bg-secondary focus-visible:outline-2",
                    activePath === href && "bg-accent font-bold text-primary")}>{linkLabel}</Link>
              </li>)}
            </ul>
          </details>;
        })}
      </nav>
      {children && <div className="min-w-0">{children}</div>}
    </div> : <>
    <div className="border-b bg-white">
      <nav ref={tabStrip} aria-label="أقسام لوحة التحكم" className="dashboard-width overflow-x-auto">
        <div className="flex w-max min-w-full gap-2">
        {links.map(({ href, label }) => {
          const active = activePath === href.split("?")[0];
          return <Link key={href} href={href} aria-current={active ? "page" : undefined}
          className={cn("inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold first:ps-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px]",
            active ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:bg-secondary hover:text-primary")}>{label}</Link>;
        })}
        </div>
      </nav>
    </div>
    {children}
    </>}
  </div>;
}
