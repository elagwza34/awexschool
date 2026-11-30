"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { adminNavigationDomains, dashboardLinks, dashboardRoles, isAdminWorkspace, messagesPath, type DashboardRole } from "@/features/auth/dashboard-roles";
import { reportingDashboardHref } from "@/features/reporting/activity";
import { cn } from "@/lib/utils";

type NavigationLink = { href: string; label: string };

function portalDomains(role: DashboardRole, links: NavigationLink[]) {
  const home = role === "customer_service" ? "/customer-service" : "/" + role;
  const staff = role === "manager" || role === "support" || role === "customer_service";
  const groups = new Map<string, NavigationLink[]>();
  for (const link of links) {
    const path = link.href.split("?")[0];
    let label = staff ? "الطلبات والنشاط" : "التعليم والمتابعة";
    if (path === home) label = link.label;
    else if (path === "/account" || path === "/teacher/profile") label = "الحساب";
    else if (path === "/finance" || path === "/teacher/finance") label = "المالية";
    else if ([messagesPath, "/reports", "/notifications"].includes(path)) label = "التواصل والتقارير";
    const group = groups.get(label);
    if (group) group.push(link);
    else groups.set(label, [link]);
  }
  return Array.from(groups, ([label, links]) => ({ label, links }));
}

export function LivePortalNavigation({ name, roles, accountRole, children }: {
  name: string; roles: readonly string[]; accountRole?: DashboardRole; children?: ReactNode;
}) {
  const pathname = usePathname();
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
  const domains = adminWorkspace ? adminNavigationDomains(roles) : portalDomains(current.role, links);
  const activeLink = domains.flatMap(({ links }) => links).reduce<NavigationLink | undefined>((best, link) => {
    const path = link.href.split("?")[0];
    return (pathname === path || pathname.startsWith(path + "/"))
      && path.length > (best?.href.split("?")[0].length ?? 0) ? link : best;
  }, undefined);
  const activeDomain = domains.find(({ links }) => links.some((link) => link === activeLink)) ?? domains[0];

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

    <div className="border-b bg-white">
      <nav aria-label={adminWorkspace ? "أقسام الإدارة" : "أقسام لوحة التحكم"} className="dashboard-width flex flex-wrap items-start gap-2 py-3">
        {domains.map((domain) => (
          <Link key={domain.label} href={domain.links[0].href}
            aria-current={domain === activeDomain ? "location" : undefined}
            className={cn("inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold hover:bg-secondary focus-visible:outline-2",
              domain === activeDomain && "bg-accent text-primary")}>{domain.label}</Link>
        ))}
      </nav>
    </div>
    {activeDomain && activeDomain.links.length > 1 && (
      <div className="border-b bg-white">
        <nav aria-label={activeDomain.label} className="dashboard-width flex flex-wrap gap-x-2">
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
