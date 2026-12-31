"use client";
import Link from "next/link";
import {usePathname,useSearchParams} from "next/navigation";
import {useId,useState,useSyncExternalStore,type ReactNode} from "react";
import {ChevronDown} from "lucide-react";
import {dashboardSections,type Destination} from "@/features/auth/dashboard-sections";

function subscribe(notify:()=>void){
  window.addEventListener("hashchange",notify);
  window.addEventListener("popstate",notify);
  return ()=>{
    window.removeEventListener("hashchange",notify);
    window.removeEventListener("popstate",notify);
  };
}

function Branch({item,icon}:{item:Destination;icon?:ReactNode}){
  const id=useId();
  const [expanded,toggle]=useState(!!item.active);
  const children=item.children;
  const selected=item.active&&!children?.some(child=>child.active);
  const label=<>{icon}<span>{item.label}</span></>;
  return <div data-branch={item.href}>
    <div className="nav-line" data-active={item.active||undefined}>
      {item.href.includes("#")?
        <a href={item.href} aria-current={selected?"page":undefined}>{label}</a>:
        <Link href={item.href} prefetch={false} aria-current={selected?"page":undefined}>{label}</Link>}
      {!!children?.length&&<button type="button" aria-controls={id} aria-expanded={expanded}
        aria-label={"أقسام "+item.label} onClick={()=>toggle(open=>!open)}>
        <ChevronDown size={17} aria-hidden/>
      </button>}
    </div>
    {!!children?.length&&<div id={id} hidden={!expanded} className="nav-children" role="group" aria-label={item.label}>
      {children.map(child=><Branch key={child.href} item={child}/>)}
    </div>}
  </div>;
}

export function DashboardNavigationItem({href,label,active,role,roles=[role],icon}:Destination&{
  role:string;roles?:readonly string[];icon?:ReactNode;
}){
  const path=usePathname();
  const query=useSearchParams();
  const hash=useSyncExternalStore(subscribe,()=>location.hash,()=>"");
  const children=dashboardSections(href.split("?")[0],role,roles,path,query,hash);
  return <Branch key={path+"?"+query+hash} icon={icon} item={{href,label,active,children}}/>;
}
