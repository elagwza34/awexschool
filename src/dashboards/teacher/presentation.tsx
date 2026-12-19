import Link from "next/link";
import { Inbox, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export const card="soft-card ts-panel";
export const action="ts-action";
export const grid="ts-grid";

export function Heading({icon:Icon,children}:{icon:LucideIcon;children:ReactNode}) {
  return <h2 className="ts-heading"><Icon aria-hidden size={21}/>{children}</h2>;
}
export function Empty({children}:{children:ReactNode}) {
  return <div className="ts-empty"><Inbox size={40} aria-hidden/><p>{children}</p></div>;
}
export const empty=<Empty>لا توجد سجلات في هذا النطاق حاليًا.</Empty>;

export function Status({state,children}:{state?:string;children:ReactNode}) {
  return <span className="ts-pill" data-state={state}>{children}</span>;
}

export function Indicator({icon:Icon,href,label,value}:{icon:LucideIcon;href?:string;label:string;value:ReactNode}) {
  const content=<>
    <Icon aria-hidden size={40}/><span>{label}</span><strong>{value}</strong>
  </>;
  return href?<Link className="soft-card" href={href}>{content}</Link>:<div className="soft-card">{content}</div>;
}

export function Page({area,title,children}:{area:string;title:ReactNode;children:ReactNode}) {
  return <main id="main-content" tabIndex={-1} dir="rtl" data-area={area} className="dashboard-width ts-page">
    <h1 className="sr-only print:not-sr-only">{title}</h1>
    {children}
  </main>;
}

export function Loading() {
  return <div className="dashboard-width ts-page" role="status">
    <span className="sr-only">جاري تحميل بيانات المدرس…</span>
    <div className={grid} aria-hidden>{[1,2,3].map(key=><div key={key} className="ts-skeleton"/>)}</div>
  </div>;
}
