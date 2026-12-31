"use client";
import {useCallback,useEffect,useState,useTransition} from "react";
import {decideTarget,submitTarget} from "./correction-actions";
import {completeValue,currentTarget,decisions,fieldNames,openTargets,requiredFields,targetFields,targetId,type Options,type ReviewState,type Values} from "./correction-model";
import {documentNames,type Onboarding} from "./onboarding";
import {locations} from "./teaching-locations";
import {teacherDates} from "./intake-values";

const btn="min-h-10 rounded-lg border bg-white px-3 text-sm font-bold text-primary disabled:opacity-50";
const empty:Options={subjects:[],grades:[]};

export function CorrectionPanel({id,state,profile=false,admin=false,step,options=empty,documents,sent=false}:{
 id:string;state:ReviewState;profile?:boolean;admin?:boolean;step?:number;options?:Options;documents?:Onboarding;sent?:boolean;
}){
 const all=[...Object.keys(state.groups),...Object.keys(state.values)];
 const keys=all.filter(k=>!step||step===itemStep(k));
 const open=openTargets(state);
 const required=requiredFields(profile,state.values);
 const missing=required.filter(k=>!completeValue(k,state.values[k],profile));
 const replaced=Object.keys(documents?.files??{}).filter(k=>["rejected","replace"].includes(documents?.events.find(e=>e.item===k)?.action??""));
 const resubmitted=Object.keys(documents?.files??{}).filter(k=>documents?.events.find(e=>e.item===k)?.action==="submitted");
 const pending=open.filter(e=>e.decision!=="resubmitted");
 const approved=required.filter(k=>currentTarget(state,k)?.decision==="approved");
 const docs=!profile&&"birth" in state.values;
 const [selected,setSelected]=useState<string[]>([]);
 useEffect(()=>{
  if(!docs||sent||admin)return;
  const measure=()=>{
   const selected=["official","card","degree","agree"].filter(k=>{
    const input=document.getElementById(targetId(id,"upload"+k))?.querySelector("input");
    if(!input?.validity.valid)return false;
    if(k==="official")return completeValue(k,input.value);
    return k==="agree"?input.checked:!!input.files?.length;
   });
   setSelected(selected);
  };
  const schedule=()=>requestAnimationFrame(measure);
  document.addEventListener("input",schedule);
  document.addEventListener("change",schedule);
  return ()=>{document.removeEventListener("input",schedule);document.removeEventListener("change",schedule)};
 },[admin,id,docs,sent]);
 const remaining=docs&&!sent?["official","card","degree","agree"].filter(k=>!selected.includes(k)):[];
 const count=required.length+(docs?4:0);
 const percent=Math.round((count-missing.length-remaining.length)*100/count);
 const jump=useCallback((key:string)=>{
  const node=document.getElementById(targetId(id,key));
  if(!node){document.getElementById("documents")?.scrollIntoView({block:"center"});return;}
  for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent instanceof HTMLDetailsElement)parent.open=true;
  if(node instanceof HTMLDetailsElement)node.open=true;
  node.scrollIntoView({block:"center"});
  node.querySelector<HTMLElement>("input:not([type=hidden]),select,textarea,button")?.focus({preventScroll:true});
 },[id]);
 useEffect(()=>{
  const go=()=>{
   const start="#correction-"+id+"-";
   if(!location.hash.startsWith(start))return;
   const key=location.hash.slice(start.length);
   if(/^[a-zA-Z]+$/.test(key)||/^file\d+$/.test(key))jump(key);
  };
  const frame=requestAnimationFrame(go);
  window.addEventListener("hashchange",go);
  return ()=>{cancelAnimationFrame(frame);window.removeEventListener("hashchange",go)};
 },[id,step,jump]);
 const issues=[...new Set([...pending.map(e=>e.target),...missing.filter(k=>!pending.some(e=>e.fields.includes(k))),...remaining,...replaced])];
 return <div className="grid min-w-0 gap-2 text-sm [overflow-wrap:anywhere]">
  {(!admin||!step||step===1)&&<section className="grid gap-2 rounded-xl border bg-white p-3">
   <div className="flex flex-wrap justify-between gap-2 font-bold"><span>اكتمال البيانات · {percent}%</span>
    <span>اعتماد الحقول المطلوبة · {approved.length} من {required.length}</span>
    <span>تعديلات مفتوحة · {open.length+replaced.length+resubmitted.length}</span></div>
   <progress aria-label="اكتمال البيانات" className="h-2 w-full accent-emerald-700" value={percent} max={100}/>
   {!admin&&<><h3 className="font-bold">البيانات والمستندات الناقصة</h3>
    {!issues.length&&<p>لا توجد بيانات ناقصة أو تعديلات مطلوبة منك حاليًا.</p>}
    {issues.map(k=>{
     const request=pending.find(e=>e.target===k);
     const upload=remaining.includes(k);
     const text=upload?(k==="agree"?"الموافقة على الاتفاقية":fieldNames[k]||documentNames[k]):fieldNames[k]||documentNames[k];
     return <button key={k} type="button" className="rounded-lg bg-amber-50 p-2 text-start text-amber-950 underline" onClick={()=>jump(upload?"upload"+k:k)}>
      {text} · {request?.reason||documents?.events.find(e=>e.item===k)?.reason||(upload?"استكمال التوثيق":"بيانات ناقصة")}
     </button>;
    })}
    {(open.length>pending.length||resubmitted.length>0)&&<p>أُعيد إرسال التعديلات للمراجعة. يبقى الاعتماد بقرار الإدارة.</p>}
   </>}
  </section>}
  {!admin&&docs&&!sent&&<p className="text-xs">تتاح حقول التوثيق بعد القبول المبدئي وإتاحة الاتفاقية. لا يُعتمد الملف تلقائيًا عند اكتماله.</p>}
  <h4 className="font-bold">{admin?"مراجعة الحقول والأقسام":"حالة الحقول والأقسام"}</h4>
  {keys.map(k=><Target key={k} id={id} state={state} name={k} admin={admin} profile={profile} options={options}/>)}
 </div>;
}

export function itemStep(key:string){
 if(key==="official")return 3;
 return ["fullName","phone","personal","country","governorate","city","birth","location"].includes(key)?1:2;
}

function Target({id,state,name,admin,profile,options}:{id:string;state:ReviewState;name:string;admin:boolean;profile:boolean;options:Options}){
 const [busy,start]=useTransition();
 const [error,show]=useState("");
 const [memo,reason]=useState(""),[more,extra]=useState("");
 const fields=targetFields(state,name);
 const latest=currentTarget(state,name);
 const version=latest?.id??0;
 const events=state.history.filter(e=>e.target===name);
 const own=events[0];
 const conflict=openTargets(state).find(e=>e.target!==name&&e.fields.some(k=>fields.includes(k)));
 const returned=own&&["changes","rejected"].includes(own.decision);
 const submitted=own?.decision==="resubmitted";
 const editable=!state.closed&&!conflict;
 const section=!!state.groups[name];
 const complete=fields.every(f=>completeValue(f,state.values[f],profile));
 const status=conflict?.decision??(section&&latest?.target!==name?undefined:latest?.decision)??(complete?"pending":fields.some(f=>state.values[f])?"draft":"missing");
 const explain=events.find(e=>["changes","rejected"].includes(e.decision));
 const view=(values:Values)=>fields.map(f=>{
  const raw=values[f];
  const value=Array.isArray(raw)?raw.map(g=>options.grades.find(x=>x.id===g)?.name??g).join("، "):f==="subject"?options.subjects.find(s=>s.id===raw)?.name??raw:raw;
  return <p key={f} className="whitespace-pre-wrap"><strong>{fieldNames[f]}</strong> · {value===null||value===""?"غير مدخل":value}</p>;
 });
 const perform=(action:()=>Promise<boolean>)=>start(async()=>{
  show("");
  const ok=await action().catch(()=>false);
  if(ok){reason("");extra("")}
  show(ok?"تم الحفظ.":"تعذّر الحفظ. راجع القيم وتأكد من آخر قرار قبل المحاولة.");
 });
 const decide=(op:string)=>{
  if(op!=="approved"&&!memo.trim())return show("اكتب سبب التعديل أو الرفض.");
  if(!confirm("تأكيد القرار بشأن "+fieldNames[name]+"؟"))return;
  perform(()=>decideTarget(id,profile,name,version,op,memo,more));
 };
 const optional=!fields.some(f=>requiredFields(profile,state.values).includes(f)||f==="official");
 if(!admin&&!complete&&optional&&!latest)return null;
 return <details id={targetId(id,name)} open={!!(returned||submitted||error||busy)} className={"min-w-0 scroll-mt-24 rounded-xl border p-3 "+(returned?"border-amber-300 bg-amber-50":submitted?"border-emerald-300 bg-emerald-50":"bg-white")}>
  <summary className="cursor-pointer font-semibold">{section?"قسم · ":""}{fieldNames[name]} <span className="ms-1 rounded-lg bg-slate-100 px-2 py-1 text-xs">{!complete&&!own&&optional?"اختياري":decisions[status]}</span></summary>
  <div className="mt-3 grid min-w-0 gap-2">
   {submitted&&own.proposed?<div className="grid gap-2 sm:grid-cols-2">
    <div className="rounded-lg bg-white p-2"><h5 className="font-bold">قبل التعديل</h5>{view(own.prior)}</div>
    <div className="rounded-lg bg-white p-2"><h5 className="font-bold">القيمة المقترحة</h5>{view(own.proposed)}</div>
    <time>{new Date(own.recorded_at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</time>
   </div>:view(state.values)}
   {(submitted||returned)&&explain&&<p className="whitespace-pre-wrap font-semibold">السبب · {explain.reason} {explain.extra}</p>}
   {conflict&&<p>تتم المراجعة ضمن {fieldNames[conflict.target]}.</p>}
   {admin&&editable&&!returned&&<fieldset disabled={busy} className="grid min-w-0 gap-2">
    <label>سبب طلب التعديل أو الرفض<input className="field" maxLength={1000} value={memo} onChange={e=>reason(e.target.value)}/></label>
    <label>معلومات إضافية مطلوبة (اختياري)<textarea className="field" maxLength={500} value={more} onChange={e=>extra(e.target.value)}/></label>
    <div className="flex flex-wrap gap-2">
     <button type="button" className={btn} onClick={()=>decide("changes")}>{submitted?"طلب تعديل مرة أخرى":"طلب تعديل"}</button>
     <button type="button" className={btn} onClick={()=>decide("approved")} disabled={!submitted&&(!complete||own?.id===version&&own?.decision==="approved")}>{submitted?"اعتماد التعديل":"اعتماد العنصر"}</button>
     <button type="button" className={btn} onClick={()=>decide("rejected")}>رفض العنصر</button>
    </div>
   </fieldset>}
   {!admin&&editable&&returned&&<form key={version} className="grid min-w-0 gap-2" onSubmit={event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    perform(()=>submitTarget(id,profile,name,version,form));
   }}>
    <Editor fields={fields} values={events.find(e=>e.proposed)?.proposed??state.values} options={options} base={state.values} profile={profile}/>
    <button disabled={busy} type="submit" className="min-h-11 rounded-lg bg-primary px-3 font-bold text-white">تعديل وإعادة إرسال للمراجعة</button>
   </form>}
   {events.length>0&&<details><summary>سجل العنصر ({events.length})</summary>{events.map(e=><div className="grid gap-1 border-t py-2" key={e.id}>
     <strong>{decisions[e.decision]} · {new Date(e.recorded_at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</strong>
     {admin&&<bdi>{e.actor}</bdi>}{e.reason} {e.extra}{e.proposed&&<>{view(e.prior)}{view(e.proposed)}</>}
   </div>)}</details>}
   <p role="status" className="empty:hidden">{busy?"جارٍ الحفظ…":error}</p>
  </div>
 </details>;
}

function Editor({fields,values,options,base,profile}:{fields:string[];values:Values;options:Options;base:Values;profile:boolean}){
 const [subject,select]=useState(String(values.subject??base.subject??""));
 const [country,choose]=useState(String(values.country??base.country??""));
 const dates=teacherDates();
 return <>{fields.map(f=>{
  const value=String(values[f]??"");
  if(f==="subject")return <label key={f}>{fieldNames[f]}<select name={f} className="field" required value={subject} onChange={e=>select(e.target.value)}>
   <option value="">اختر المادة</option>{options.subjects.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>;
  if(f==="grades")return <fieldset key={f} className="flex min-w-0 flex-wrap gap-3"><legend>{fieldNames[f]}</legend>
   {options.grades.filter(g=>options.subjects.find(s=>s.id===subject)?.allowed.includes(g.id)).map(g=>
    <label key={g.id}><input name={f} type="checkbox" value={g.id} defaultChecked={Array.isArray(values.grades)&&values.grades.includes(g.id)}/> {g.name}</label>)}</fieldset>;
  if(f==="country"||f==="governorate"&&base.country!==undefined)return <label key={f}>{fieldNames[f]}
   <select className="field" required name={f} defaultValue={value} onChange={e=>{if(f==="country")choose(e.target.value)}}>
    <option value="">اختر</option>{Object.keys(f==="country"?locations:locations[country]??{}).map(key=><option key={key}>{key}</option>)}
   </select></label>;
  const required=fields.length===1||!!value||!(["university","college","department"].includes(f)||profile&&["displayName","experience","approach"].includes(f));
  if(f==="bio"||f==="approach")return <label key={f}>{fieldNames[f]}<textarea className="field min-h-24" name={f} required={required} defaultValue={value} maxLength={f==="bio"?1500:profile?1200:1000}/></label>;
  return <label key={f}>{fieldNames[f]}<input className="field" name={f} defaultValue={value} required={required}
   type={f==="birth"?"date":f==="experience"?"number":f==="phone"?"tel":"text"}
   min={f==="birth"?dates.earliest:0} max={f==="birth"?dates.latest:profile?32767:70} maxLength={160}/></label>;
 })}</>;
}
