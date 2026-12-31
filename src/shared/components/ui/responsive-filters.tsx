"use client";

import {useId,useRef,useState,useSyncExternalStore,type ReactNode,type ComponentProps} from "react";
import {SlidersHorizontal,X} from "lucide-react";
import {useSearchParams} from "next/navigation";
import "./responsive-filters.css";

const media="(max-width: 1023px)";
function subscribe(update:()=>void){
 const query=matchMedia(media);
 query.addEventListener("change",update);
 return ()=>query.removeEventListener("change",update);
}
function useCompact(){
 return useSyncExternalStore(subscribe,()=>matchMedia(media).matches,()=>false);
}

function Sheet({count,children,open,reset,apply,form}:{
 count:number;children:ReactNode;open:()=>void;reset:()=>void;apply?:()=>void;form?:string;
}){
 const title=useId();
 const dialog=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 return <>
  <button type="button" className="filter-trigger" aria-haspopup="dialog" ref={trigger}
   onClick={()=>{open();dialog.current?.showModal();dialog.current?.querySelector("section")?.scrollTo(0,0)}}>
   <SlidersHorizontal size={18} aria-hidden/>فلترة
   {count>0&&<span aria-label={count+" فلاتر مفعلة"}>{count}</span>}
  </button>
  <dialog className="filter-sheet" dir="rtl" aria-labelledby={title} ref={dialog}
   onClose={()=>trigger.current?.focus({preventScroll:true})}
   onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
   <div>
    <header><h2 id={title}>فلترة</h2>
     <button type="button" aria-label="إغلاق الفلاتر" onClick={()=>dialog.current?.close()}><X size={20}/></button>
    </header>
    <section>{children}</section>
    <footer>
     <button type={form?"submit":"button"} form={form} onClick={apply?()=>{apply();dialog.current?.close()}:undefined}>عرض النتائج</button>
     <button type="button" onClick={reset}>إعادة ضبط</button>
    </footer>
   </div>
  </dialog>
 </>;
}

type Values=Record<string,string>;
export function ResponsiveFilters({values,defaults={},apply,children}:{
 values:Values;defaults?:Values;apply:(next:Values)=>void;
 children:(values:Values,change:(updates:Values)=>void,compact:boolean)=>ReactNode;
}){
 const [draft,setDraft]=useState(values);
 const keys=Object.keys(values);
 if(!useCompact()||!keys.length)return children(values,apply,false);
 return <Sheet count={keys.filter(k=>values[k]!== (defaults[k]??"")).length}
  open={()=>setDraft(values)} apply={()=>apply(draft)}
  reset={()=>setDraft(Object.fromEntries(keys.map(k=>[k,defaults[k]??""])))}>
   {children(draft,patch=>setDraft(old=>({...old,...patch})),true)}
 </Sheet>;
}

// Render the same server-supplied controls once. Remounting discards unsubmitted edits.
export function FilterForm({keys,children,...props}:ComponentProps<"form">&{keys:string[]}){
 const params=useSearchParams();
 const id=useId();
 const [version,reopen]=useState(0);
 const ref=useRef<HTMLFormElement>(null);
 const [cleared,clear]=useState(false);
 const keep=["q","sort","dir","size"].filter(k=>params.has(k)&&!keys.includes(k)).map(k=>
   <input key={k} type="hidden" name={k} value={params.get(k)??""}/>);
 if(!useCompact())return <form {...props}>{keep}{children}</form>;
 return <Sheet count={keys.reduce((sum,k)=>sum+params.getAll(k).filter(Boolean).length,0)} form={id}
   open={()=>{clear(false);reopen(v=>v+1)}}
   reset={()=>{
     clear(true);
     for(const field of Array.from(ref.current?.elements??[])){
       if(field instanceof HTMLSelectElement)field.selectedIndex=0;
       if(field instanceof HTMLInputElement&&field.type==="checkbox")field.checked=false;
       else if(field instanceof HTMLInputElement&&field.type!=="hidden")field.value="";
     }
   }}>
   <form {...props} key={version} ref={ref} id={id} noValidate={cleared}
    onSubmit={event=>{
      const form=event.currentTarget;
      if(cleared){
        for(const field of Array.from(form.elements)){
          if(field instanceof HTMLInputElement&&field.value) {
            if(!field.reportValidity()){event.preventDefault();return}
          }
        }
        for(const key of keys){
          const field=form.elements.namedItem(key);
          if(field instanceof HTMLInputElement&&!field.value)field.disabled=true;
        }
      }
      form.closest("dialog")?.close();
    }}>{keep}{children}</form>
 </Sheet>;
}
