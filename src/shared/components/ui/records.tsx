"use client";
import { ResponsiveFilters } from "@/shared/components/ui/responsive-filters";

import { Children, useRef, useState, type ReactNode } from "react";
import { Search } from "lucide-react";

type Props = {
  labels: string[];
  categories?: string[];
  children: ReactNode;
  label: string;
  layout?: "grid" | "list";
  alwaysSearch?: boolean;
  initialIndex?: number;
};

const size = 9;

export function Records({labels, categories, children, label, layout="grid", alwaysSearch=false, initialIndex=0}:Props) {
  const input=useRef<HTMLInputElement>(null);
  const [term,setTerm]=useState("");
  const [category,setCategory]=useState("");
  const [page,setPage]=useState(Math.floor(Math.max(initialIndex,0)/size));
  const options=Array.from(new Set(categories));
  const selected=options.includes(category)?category:"";
  const matches=labels.map((_,i)=>i).filter(i=>
    (!selected||categories?.[i]===selected)&&labels[i].toLowerCase().includes(term.trim().toLowerCase()));
  const last=Math.max(0,Math.ceil(matches.length/size)-1);
  const current=Math.min(page,last);
  const visible=new Set(matches.slice(current*size,current*size+size));
  const controls=alwaysSearch||labels.length>3||term||options.length>1;
  if(!labels.length) return null;
  return <>
    {controls&&<div className="ts-filters print:hidden">
      <label className="flex min-w-0 flex-1 items-center gap-2"><Search aria-hidden size={20}/>
        <input ref={input} type="search" className="field" aria-label={label} placeholder={label} value={term}
          onChange={e=>{setTerm(e.target.value);setPage(0);}}/>
      </label>
      {options.length>1&&<ResponsiveFilters values={{category:selected}} apply={v=>{setCategory(v.category);setPage(0)}}>{(draft,change)=><select aria-label={"فلتر "+label} className="field" value={draft.category}
        onChange={e=>change({category:e.target.value})}>
        <option value="">كل الحالات</option>
        {options.map(option=><option key={option}>{option}</option>)}
      </select>}</ResponsiveFilters>}
      <span className="text-sm" aria-live="polite">النتائج {matches.length}</span>
      {(term||selected)&&<button type="button" className="min-h-11 px-2 text-sm font-bold text-primary underline"
        onClick={()=>{setTerm("");setCategory("");setPage(0);input.current?.focus();}}>مسح عوامل التصفية</button>}
    </div>}
    {!matches.length&&<p role="status">لا توجد نتائج مطابقة.</p>}
    <div className={layout==="grid"?"ts-grid":"ts-list"}>
      {Children.map(children,(child,i)=><div className={visible.has(i)?"contents":"hidden print:contents"}>{child}</div>)}
    </div>
    {last>0&&<div className="flex items-center justify-center gap-4 print:hidden">
      <button type="button" className="ts-action" disabled={!current} onClick={()=>setPage(current-1)}>السابق</button>
      <span aria-live="polite">{current+1} من {last+1}</span>
      <button type="button" className="ts-action" disabled={current===last} onClick={()=>setPage(current+1)}>التالي</button>
    </div>}
  </>;
}
