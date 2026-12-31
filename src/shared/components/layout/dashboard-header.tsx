import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { UserRound } from "lucide-react";
import { MobileNavigationDrawer } from "./mobile-navigation-drawer";

export function DashboardBrand() {
  return <Link href="/" aria-label="LiveSchool، الصفحة الرئيسية" className="flex min-h-11 min-w-0 items-center">
    <Image src="/awex-school-emerald.png" alt="LiveSchool" width={2172} height={724}
      className="h-auto w-32 max-w-full object-contain" unoptimized />
  </Link>;
}

type HeaderProps = {
  title: string;
  roleLabel: string;
  name: string;
  accountHref: string;
  navigation: ReactNode;
  drawerClassName: string;
  actions?: ReactNode;
  notifications?: ReactNode;
};

export function DashboardHeader({ title, roleLabel, name, accountHref, navigation,
  drawerClassName, actions, notifications }: HeaderProps) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join(" ");
  return <header dir="rtl" className="dashboard-header print:hidden">
    <MobileNavigationDrawer title={title} className={drawerClassName}>{navigation}</MobileNavigationDrawer>
    <div className="me-auto min-w-0 lg:me-1"><DashboardBrand /></div>
    <strong className="me-auto hidden min-w-0 truncate text-lg font-bold lg:block">{title}</strong>
    {actions}
    {notifications}
    <Link href={accountHref} data-dashboard-account
      className="flex h-11 shrink-0 items-center gap-2 rounded-xl text-start lg:border-s lg:ps-3">
      <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-accent text-sm font-bold text-primary">
        {initials ? <span data-initials={initials} className="before:content-[attr(data-initials)]" /> : <UserRound size={21} />}
      </span>
      <span className="max-lg:sr-only max-w-40 min-w-0 leading-5">
        <span className="sr-only">حسابي، </span>
        <bdi className="block truncate text-sm font-bold" title={name}>{name}</bdi>
        <span className="block text-xs text-muted-foreground">{roleLabel}</span>
      </span>
    </Link>
  </header>;
}
