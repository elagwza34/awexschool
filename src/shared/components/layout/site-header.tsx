"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Brand } from "@/shared/components/shared";
import { Button } from "@/shared/components/ui/button";
import { cn } from "@/shared/utils/class-names";
import { maintainAuthDrafts } from "@/features/auth/auth-draft";
import { isAdminWorkspace } from "@/features/auth/dashboard-roles";

const navigation = [
  { href: "/stages", title: "المراحل الدراسية" },
  { href: "/subjects", title: "المواد التعليمية" },
  { href: "/courses", title: "المقررات" },
  { href: "/groups", title: "المجموعات" },
  { href: "/teachers", title: "المدرسين" },
  { href: "/faq", title: "الأسئلة الشائعة" },
];

export function SiteHeader({ dashboardHref }: { dashboardHref?: string }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const isHome = path === "/";
  const router = useRouter();
  useEffect(() => {
    if (!isHome && !path.startsWith("/courses/")) return;
    const restore = (event: PageTransitionEvent) => { if (event.persisted) router.refresh(); };
    const revisit = () => { if (document.visibilityState === "visible") router.refresh(); };
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", revisit);
    return () => {
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", revisit);
    };
  }, [isHome, path, router]);
  const showLogin = path !== "/login" && path !== "/register";
  useEffect(() => {
    maintainAuthDrafts(Boolean(dashboardHref) || path === "/account" || path.startsWith("/account/"));
  }, [dashboardHref, path]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        document.getElementById("mobile-toggle")?.focus();
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [open]);
  const dashboardPath = /^\/(?:account|owner|admin|manager|support|customer-service|teacher|student|parent|workspace|messages|notifications|finance|reports|exam-management|exams)(?:\/|$)/;
  if (path === "/account/teacher" || (dashboardHref && (dashboardPath.test(path) || isAdminWorkspace(path)))) {
    return null;
  }
  return (
      <header
        data-home-header=""
        className="fixed inset-x-0 top-0 z-30 border-b border-emerald-950/10 bg-white shadow-sm"
      >
      <div className="site-header-width">
      <div className={cn("container-shell flex min-h-17 items-center justify-between gap-4",
        dashboardHref && "max-sm:gap-1 max-sm:[&>a]:min-w-0 max-sm:[&>a]:shrink max-sm:[&>a>img]:max-w-full")}>
        <Brand />
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden items-center gap-6 xl:flex"
        >
          {navigation.map(({ href, title }) => (
            <Link
              aria-current={path.startsWith(href) ? "page" : undefined}
              key={href}
              className={cn(
                "inline-flex min-h-11 items-center text-sm font-semibold transition-colors hover:text-primary",
                path.startsWith(href) &&
                  "text-primary underline decoration-2 underline-offset-8",
              )}
              href={href}
            >
              {title}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {dashboardHref ? (
            <Button asChild className="whitespace-nowrap rounded-full max-sm:px-2">
              <Link href={dashboardHref} onClick={() => setOpen(false)}>لوحة التحكم</Link>
            </Button>
          ) : showLogin && (
            <Button asChild variant="ghost" className="hidden rounded-full sm:inline-flex">
              <Link href="/login">تسجيل الدخول</Link>
            </Button>
          )}
          {!dashboardHref && <Button asChild className="hidden rounded-full sm:inline-flex">
            {isHome ? <a href="#trial">احجز حصة مجانية</a> : <Link href="/#trial">احجز حصة مجانية</Link>}
          </Button>}
          <Button
            id="mobile-toggle"
            aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            variant="outline"
            size="icon"
            className="xl:hidden"
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
      {open && (
        <nav
          id="mobile-navigation"
          data-lenis-prevent=""
          aria-label="التنقل على الهاتف"
          className="container-shell grid max-h-[75svh] gap-1 overflow-y-auto border-t py-4 xl:hidden"
        >
          {(dashboardHref ? navigation : [
            ...navigation,
            { href: isHome ? "#trial" : "/#trial", title: "احجز حصة مجانية" },
          ]).map(({href, title}) => (
              <Link
                key={href}
                href={href}
                aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}
                className="block rounded-lg px-3 py-3 hover:bg-accent aria-[current=page]:bg-accent aria-[current=page]:font-semibold"
                onClick={() => setOpen(false)}
              >
                {title}
              </Link>
          ))}
          {!dashboardHref && <div className={cn("mt-3 grid gap-2 border-t pt-4",showLogin && "grid-cols-2")}>
            {showLogin && <Button asChild variant="outline" className="min-h-11">
              <Link href="/login" onClick={() => setOpen(false)}>تسجيل الدخول</Link>
            </Button>}
            <Button asChild className="min-h-11">
              <Link href="/register" onClick={() => setOpen(false)}>تسجيل جديد</Link>
            </Button>
          </div>}
        </nav>
      )}
      </div>
      {isHome && (
        <span
          aria-hidden="true"
          data-home-progress
          className="absolute inset-x-4 bottom-0 h-0.5 origin-right scale-x-0 rounded-full bg-[#1a9b79]"
        />
      )}
    </header>
  );
}
