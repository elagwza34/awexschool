"use client";

import { Children, useState, type ReactNode } from "react";
import { Search } from "lucide-react";

export function Records({labels, children, label}: {labels:string[];children:ReactNode;label:string}) {
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(0);
  const matches = labels.map((_,i)=>i).filter(i=>labels[i].toLowerCase().includes(term.trim().toLowerCase()));
  const last = Math.max(0,Math.ceil(matches.length/9)-1);
  const current = Math.min(page,last);
  const visible = new Set(matches.slice(current*9,current*9+9));
  return <>
    <label className="flex items-center gap-3 print:hidden"><Search aria-hidden size={20}/>
      <input type="search" className="field" aria-label={label} placeholder={label} value={term}
        onChange={e=>{setTerm(e.target.value);setPage(0);}}/>
      <span className="shrink-0 text-sm" aria-live="polite">{matches.length} نتائج</span>
    </label>
    {!matches.length && <p role="status">لا توجد نتائج مطابقة.</p>}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {Children.toArray(children).map((child,i)=><div key={labels[i]+i} className={visible.has(i)?"contents":"hidden print:contents"}>{child}</div>)}
    </div>
    {last>0 && <div className="flex items-center justify-center gap-4 print:hidden">
      <button className="ts-action" disabled={!current} onClick={()=>setPage(current-1)}>السابق</button>
      <span aria-live="polite">{current+1} من {last+1}</span>
      <button className="ts-action" disabled={current===last} onClick={()=>setPage(current+1)}>التالي</button>
    </div>}
  </>;
}
