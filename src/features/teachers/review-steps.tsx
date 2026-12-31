"use client";
import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import {itemStep} from "./correction-panel";
import {fieldNames,openTargets,requiredFields,completeValue,type ReviewState} from "./correction-model";
import {documentNames,type Onboarding} from "./onboarding";
import {useState,useTransition,type ReactNode} from "react";
import {Check,ChevronDown,ChevronLeft,ChevronRight,CircleCheck,FileCheck2,FolderOpen,GraduationCap,History,Info,MessageSquarePlus,Save,UserRound,UserRoundCheck} from "lucide-react";
import {requestChanges,saveReviewStep} from "./save-review-step";

export type ReviewEvent={application:string;step:number;event_id:number;reviewer:string;reviewer_name:string|null;recorded_at:string;decision:string;note:string};
import {stepTitles as titles,reviewProgress,type ProfileStatus} from "./profile-status";
const decisions:Record<string,string>={reviewing:"قيد المراجعة",approved:"معتمد",information:"مطلوب استكمال",accepted:"قبول مبدئي",rejected:"رفض الطلب"};
const stepIcons=[UserRound,GraduationCap,FolderOpen,FileCheck2,UserRoundCheck];
const btn="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border bg-white px-3 py-2 text-xs font-bold disabled:opacity-50 hover:border-primary";
export function ReviewSteps({id,state,scope,extended,linked,blocked,events,panels,pending,closed,canRequest,agreement,history}:{
 state?:Onboarding;scope?:ReviewState;extended:boolean;linked?:ProfileStatus;id:string;blocked?:boolean;events:ReviewEvent[];panels:ReactNode[];pending:boolean;closed:boolean;canRequest:boolean;agreement:boolean;history:ReactNode;
}){
 const [step,go]=useState(()=>{
  const target=typeof window!=="undefined"&&location.hash.startsWith("#correction-"+id+"-")?location.hash.slice(("#correction-"+id+"-").length):"";
  if(target)return itemStep(target);
  if(linked)return Math.max(1,linked.missing.findIndex(Boolean)+1);
  const {decisions,done}=reviewProgress(events,state?.approved);
  const attention=decisions.findIndex(value=>value==="reviewing"||value==="information");
  return attention>=0?attention+1:done.includes(false)?done.indexOf(false)+1:5;
 });
 const [choosing,choose]=useState(false);
 const [notes,setNotes]=useState<Record<number,string>>({});
 const [busy,start]=useTransition();
 const [message,setMessage]=useState("");
 const current=(index:number)=>events.find(e=>e.step===index);
 function navigate(n:number){go(n);choose(false);setMessage("");document.getElementById("stage-"+id)?.scrollIntoView({block:"start"})}
 function save(decision:string){
  if(busy)return;
  const number=["accepted","rejected"].includes(decision)?0:step;
  const note=(notes[step]??"").trim();
  if(!note&&["information","rejected"].includes(decision)){setMessage("اكتب سبب القرار أو البيانات المطلوبة أولًا.");return}
  if(decision!=="reviewing"&&!confirm(decision==="information"?"إرسال هذه الملاحظة للمتقدم؟":decision==="approved"?"اعتماد المرحلة ونسخها المعروضة دون تفعيل الحساب؟":decisions[decision]+"؟"))return;
  start(async()=>{
   const ok=await saveReviewStep(id,number,decision,note,current(number)?.event_id??0,state?.revision).catch(()=>false);
   if(ok)setNotes({...notes,[step]:""});
   if(ok&&decision==="approved"&&step<5){
    const next=done.findIndex((d,i)=>!d&&i!==step-1);
    navigate(next<0?step+1:next+1);
   }
   setMessage(ok?"تم تسجيل القرار.":"تعذر تسجيل القرار. راجع حالة الطلب وآخر قرار قبل المحاولة.");
  });
 }
 const latest=titles.map((_,i)=>current(i+1));
 const {count:approved,done}=reviewProgress(events,state?.approved);
 const Icon=stepIcons[step-1];
 const status=(i:number)=>done[i]?"معتمد":latest[i]?.decision==="approved"?"يلزم تجديد الاعتماد بعد التوثيق":decisions[latest[i]?.decision??""]??"بانتظار المراجعة";
 const open=scope?openTargets(scope):[];
 const missing=scope?requiredFields(false,scope.values).filter(k=>itemStep(k)===step&&!completeValue(k,scope.values[k])&&!open.some(e=>e.decision==="resubmitted"&&e.fields.includes(k))).map(k=>fieldNames[k]):[];
 if(extended&&step===1&&!scope?.values.official)missing.push(fieldNames.official);
 for(const key of ["card","degree"])if(extended&&!state?.files[key]&&(step===itemStep(key)||step===3))missing.push(documentNames[key]);
 if(current(step)?.decision==="information"&&!state?.answers?.some(a=>a.id===current(step)?.event_id))missing.push("رد المتقدم على طلب الاستكمال");
 if(step===4&&!agreement)missing.push("موافقة المتقدم على الاتفاقية");
 if(step===5&&done.slice(0,4).includes(false))missing.push("اعتماد المراحل الأربع السابقة");
 const options=[...Object.keys(scope?.groups??{}),...Object.keys(scope?.values??{}),...Object.keys(state?.files??{})].filter(k=>itemStep(k)===step);
 const waiting=options.filter(k=>open.some(e=>e.target===k&&e.decision!=="resubmitted")||["replace","rejected"].includes(state?.events.find(e=>e.item===k)?.action??""));
 const unavailable=busy||pending||!extended||!state?.revision||done[step-1]||!!missing.length||!!waiting.length||(step===5&&blocked);
 return <div className="grid min-w-0 grid-cols-1">
  <nav id={"stage-"+id} className="min-w-0 space-y-3 border-b bg-slate-50 p-4" aria-label="خطوات المراجعة">
   <div className="flex items-center justify-between font-bold">
    <span>المراحل المعتمدة</span><bdi className="text-primary">{approved} / 5</bdi>
   </div>
   <div aria-hidden className="flex gap-1">{done.map((complete,i)=><span key={i} className={"h-1.5 flex-1 rounded-full "+(complete?"bg-emerald-600":"bg-slate-200")}/>)}</div>
   <ScrollableTabs as="div" className="gap-2">
    {titles.map((title,i)=>{
     const selected=step===i+1;
     return <button key={title} disabled={busy} aria-current={selected?"step":undefined} onClick={()=>navigate(i+1)}
      className={"flex items-center gap-2.5 rounded-xl border px-2.5 py-3 text-start "+(selected?"border-emerald-200 bg-white shadow-sm":"border-transparent hover:bg-white")}>
      <span className={"grid size-7 shrink-0 place-items-center text-xs font-bold "+(selected?"text-primary":"text-slate-600")}>
       {done[i]?<Check size={16}/>:i+1}
      </span>
      <span className="text-[13px] font-bold leading-5">{title}
       <span className={"mt-1 block text-xs font-normal "+(latest[i]?.decision==="information"?"text-amber-800":"text-slate-600")}>{status(i)}</span>
      </span>
     </button>
    })}
   </ScrollableTabs>
   {!!events.length&&<p className="text-xs leading-5 text-slate-600">آخر مراجعة · {events[0].reviewer_name||events[0].reviewer}</p>}
  </nav>
  <div className="min-w-0 space-y-4 p-4 sm:p-6">
   <div className="flex flex-wrap items-center justify-between gap-2">
    <h3 className="flex items-center gap-2 text-base font-bold text-emerald-950"><Icon size={20} className="shrink-0 text-primary"/>{titles[step-1]}</h3>
    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">{status(step-1)}</span>
   </div>
   {missing.length>0&&<p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">ينقص هذه المرحلة · {missing.join("، ")}</p>}
   {latest[step-1]&&<p className="text-xs text-slate-600">آخر قرار · {decisions[latest[step-1]!.decision]} · {latest[step-1]!.note}</p>}
   {waiting.length>0&&<p>بانتظار التعديل · {waiting.map(k=>fieldNames[k]||documentNames[k]).join("، ")}</p>}
   {!closed&&<div className="sticky top-0 z-10 flex flex-wrap gap-2 border-b bg-white py-2">
    {extended&&<button className={btn+" border-primary! bg-primary! text-white"} disabled={unavailable} onClick={()=>save("approved")}><CircleCheck size={16}/>اعتماد المرحلة بالكامل</button>}
    {step<=3&&!!options.length&&<button className={btn} disabled={busy} aria-expanded={choosing} onClick={()=>choose(!choosing)}>طلب تعديلات محددة</button>}
    {step>=4&&canRequest&&<button className={btn} onClick={()=>document.getElementById("note-"+id)?.focus()}>طلب تعديلات محددة</button>}
    <span role="status" className="w-full text-sm empty:hidden">{busy?"جارٍ الحفظ…":message}</span>
   </div>}
   {choosing&&<form key={step} className="grid gap-3 rounded-xl border p-3" onSubmit={e=>{
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const targets=form.getAll("target").map(String);
    if(!targets.length||!state?.revision)return setMessage("حدد العناصر المطلوبة أولًا.");
    start(async()=>{
     const ok=await requestChanges(id,step,state.revision!,targets,String(form.get("memo"))).catch(()=>false);
     if(ok)choose(false);
     setMessage(ok?"أُرسلت طلبات التعديل.":"تعذر إرسال الطلبات. تحقق من عدم تداخل الأقسام والحقول وحدّث الصفحة.");
    });
   }}>
    <p>اختر القسم أو حقوله دون تكرار.</p>
    <div className="grid gap-2 sm:grid-cols-2">{options.map(k=><label key={k}><input type="checkbox" name="target" value={k} disabled={waiting.includes(k)}/> {fieldNames[k]||documentNames[k]}</label>)}</div>
    <label>سبب التعديل<input className="field" required maxLength={500} name="memo"/></label>
    <button disabled={busy} className={btn}>إرسال طلبات التعديل</button>
   </form>}
   {panels.map((panel,i)=><div key={i} hidden={step!==i+1} className="min-w-0 leading-7">{panel}</div>)}
   {!closed&&<fieldset disabled={busy} className="grid min-w-0 gap-3 border-t pt-4">
    <label className="grid gap-2 font-bold">ملاحظات المراجعة أو سبب القرار
     <textarea id={"note-"+id} className="field min-h-20 resize-y rounded-xl bg-slate-50/60 font-normal" placeholder="اكتب ملاحظاتك على هذه الخطوة…" rows={2} maxLength={1500} value={notes[step]??""} onChange={e=>setNotes({...notes,[step]:e.target.value})}/>
    </label>
    <p className="flex items-start gap-1.5 text-xs leading-5 text-slate-600"><Info size={15} className="mt-0.5 shrink-0"/>تظهر الملاحظة للمتقدم عند طلب الاستكمال فقط. اعتماد الخطوة لا يفعّل الحساب.</p>
    <div className="flex flex-wrap gap-2">
     <button className={btn} onClick={()=>save("reviewing")}><Save size={15}/>حفظ المراجعة</button>
     {canRequest&&<button className={btn} onClick={()=>save("information")}><MessageSquarePlus size={15}/>طلب معلومات إضافية</button>}
    </div>
    {pending&&<div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3">
     <span className="me-auto text-xs font-bold">قرار الطلب</span>
     <button className={btn+" text-primary"} onClick={()=>save("accepted")}>قبول مبدئي</button>
     <button className={btn+" border-rose-200 text-rose-700 hover:bg-rose-50"} onClick={()=>save("rejected")}>رفض الطلب</button>
    </div>}
   </fieldset>}
   <details className="group border-y py-3">
    <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold"><History size={17} className="text-primary"/>سجل المراجعة والقرارات<ChevronDown size={16} className="ms-auto group-open:rotate-180"/></summary>
    <ol className="divide-y">{events.map(e=><li key={e.event_id} className="py-3">
     <strong>{titles[e.step-1]??"الطلب"} · {decisions[e.decision]}</strong>
     <p className="my-1 text-xs text-slate-600">{e.reviewer_name||e.reviewer} · {new Date(e.recorded_at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</p>
     <p className="whitespace-pre-wrap">{e.note}</p></li>)}</ol><div className="mt-2 space-y-2 text-xs leading-6 text-slate-600">{history}</div>
   </details>
   <div className="flex items-center justify-between">
    <button className={btn} disabled={busy||step===1} onClick={()=>navigate(step-1)}><ChevronRight size={15}/>السابق</button>
    <span className="text-xs text-slate-500">الخطوة {step} من 5</span>
    <button className={btn+" text-primary"} disabled={busy||step===5} onClick={()=>navigate(step+1)}>التالي<ChevronLeft size={15}/></button>
   </div>
  </div>
 </div>
}
