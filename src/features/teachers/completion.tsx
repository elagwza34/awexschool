"use client";
import {useEffect,useRef,useState} from "react";
import {requirements} from "./onboarding";
import {teacherDraft} from "./intake-draft";

export function Completion({sent=false,id,editable=false}:{sent?:boolean;id:string;editable?:boolean}){
 const root=useRef<HTMLDivElement>(null);
 const [state,update]=useState(()=>requirements(sent,sent,sent,sent));
 const [message,notice]=useState("");
 useEffect(()=>{
  const form=root.current?.closest("form");
  if(!editable||!form)return;
  const read=()=>{
   const data=new FormData(form);
   const name=String(data.get("official")??"").trim();
   const has=(key:string)=>Number((data.get(key) as File)?.size)>0&&!!form.querySelector<HTMLInputElement>("[name="+key+"]")?.validity.valid;
   update(requirements(name.split(/\s+/).length>=4&&!name.includes("@"),has("card"),has("degree"),data.get("agree")==="yes"));
  };
  const guard=(event:BeforeUnloadEvent)=>{if(form.querySelector<HTMLInputElement>("[name=official]")?.value||Array.from(form.querySelectorAll<HTMLInputElement>("[type=file]")).some(f=>f.files?.length))event.preventDefault()};
  form.addEventListener("input",read);
  form.addEventListener("change",read);
  window.addEventListener("beforeunload",guard);
  return ()=>{form.removeEventListener("input",read);form.removeEventListener("change",read);window.removeEventListener("beforeunload",guard)};
 },[editable]);
 async function draft(save:boolean){
  const input=root.current?.closest("form")?.querySelector<HTMLInputElement>("[name=official]");
  if(!input)return;
  const values=new FormData();
  values.set("official",input.value);values.set("applicationRef",id);
  const result=await teacherDraft(save?values:undefined).catch(()=>null);
  if(result?.applicationRef?.[0]!==id)return notice("لا توجد مسودة متاحة لهذا الطلب.");
  if(!save){input.value=result.official?.[0]??"";input.dispatchEvent(new Event("input",{bubbles:true}))}
  notice(save?"تم حفظ الاسم. أعد إرفاق الملفات والموافقة عند العودة.":"تم استرجاع الاسم.");
 }
 return <div ref={root} className="grid min-w-0 gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-950">
  <strong>استكمال متطلبات التوثيق · {state.percent}%</strong>
  <progress className="h-2 w-full accent-emerald-700" max={100} value={state.percent} aria-label="استكمال التوثيق"/>
  <ul className="grid gap-1 sm:grid-cols-2">{state.rows.map(([label,done])=><li key={label}>{done?"✓":"○"} {label} · {done?"مكتمل":"متبقٍ"}</li>)}</ul>
  <p>{sent?"تم الإرسال":"يلزم إرسال المستندات بعد اكتمال البيانات"} · التفعيل بقرار الإدارة فقط.</p>
  {editable&&<div className="flex flex-wrap gap-3"><button type="button" className="min-h-10 font-bold underline" onClick={()=>draft(true)}>حفظ ومتابعة لاحقًا</button>
  <button type="button" className="min-h-10 underline" onClick={()=>draft(false)}>استرجاع المسودة</button><p role="status">{message}</p></div>}
 </div>;
}
