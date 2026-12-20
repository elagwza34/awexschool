import Link from "next/link";
import type { ReactNode } from "react";

export const cairo = new Intl.DateTimeFormat("ar-EG",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Cairo"});
export const action = "inline-flex min-h-11 items-center rounded-lg bg-primary px-4 font-bold text-white";
export function StudyList<T>({items,empty,children}:{
  items:T[]|null;empty:string;children:(item:T)=>ReactNode;
}) {
  if(!items) return <p className="soft-card p-5" role="alert">تعذّر تحميل البيانات. حاول مرة أخرى.</p>;
  if(!items.length) return <p className="soft-card p-5">{empty}</p>;
  return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.map(children)}</div>;
}
export function StudyPage({title,children,href,label}:{title:string;children:ReactNode;href?:string;label?:string}) {
  return <main id="main-content" className="dashboard-width space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{title}</h1>
      {href && label && <Link href={href} className={action}>{label}</Link>}
    </div>
    {children}
  </main>;
}
