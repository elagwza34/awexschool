"use client";
import {useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import {DocumentPreview} from "./document-preview";
import {sendDocuments} from "./document-upload";
import {DocumentField} from "./document-field";
import {answerRequest,reviewFile} from "./evidence-actions";
import {targetId} from "./correction-model";
import {documentNames,actions,type Onboarding} from "./onboarding";

export function ApplicantReply({id,request}:{id:string;request:number}){
 const [error,setError]=useState(false);
 const [busy,start]=useTransition();
 return <form className="grid gap-2" onSubmit={e=>{
  e.preventDefault();
  const data=new FormData(e.currentTarget);
  start(async()=>setError(!await answerRequest(id,request,data).catch(()=>false)));
 }}>
  <label>ردك على الإدارة<textarea className="field" name="answer" maxLength={1500} required/></label>
  <button className="min-h-10 justify-self-start font-bold text-primary" disabled={busy}>إرسال الاستكمال</button>
  {error&&<p role="alert">تعذّر الإرسال. راجع البيانات وحالة الطلب.</p>}
 </form>;
}

export function EvidenceList({id,state,admin=false,closed=false,items,summary=false}:{items?:string[];summary?:boolean;id:string;state:Onboarding;admin?:boolean;closed?:boolean}){
 return <div className="grid min-w-0 gap-3">
  {(items??Object.keys(documentNames)).map(item=>state.files[item]?summary?
   <div key={item} className="flex flex-wrap items-center justify-between gap-2 border-b py-2">
    <span>{documentNames[item]} · {actions[state.events.find(e=>e.item===item)?.action??"submitted"]}</span>
    <DocumentPreview source={"/account/teacher/documents?"+new URLSearchParams({id,item,revision:String(state.events.find(e=>e.item===item&&e.action==="submitted")?.id??0)})} label={documentNames[item]}/>
   </div>:
   <EvidenceRow key={item} id={id} item={item} state={state} admin={admin} closed={closed}/>:
   ["card","degree"].includes(item)&&<p key={item}>{documentNames[item]} · لم يُرفع بعد</p>)}
 </div>;
}

function EvidenceRow({id,item,state,admin,closed}:{id:string;item:string;state:Onboarding;admin:boolean;closed:boolean}){
 const events=state.events.filter(e=>e.item===item),latest=events[0];
 const files=[...events.filter(e=>e.action==="submitted"),{...state.files[item],id:0}];
 const revised=latest?.action==="submitted";
 const approved=events.find(e=>e.action==="approved");
 const baseline=approved?events.find(e=>e.action==="submitted"&&e.id<approved.id)?.id??0:files[1]?.id;
 const ordered=revised?[...files].sort((a,b)=>Number(b.id===baseline)-Number(a.id===baseline)):files;
 const [memo,setMemo]=useState(""),[notice,setNotice]=useState("");
 const [busy,start]=useTransition();
 const [progress,track]=useState(0);
 const router=useRouter();
 const label=documentNames[item];
 const url=(revision:number)=>"/account/teacher/documents?"+new URLSearchParams({id,item,revision:String(revision)});
 function decide(op:string){
  if(op!=="approved"&&!memo.trim())return setNotice("اكتب السبب أولًا.");
  if(!confirm(actions[op]+" · "+label+"؟"))return;
  start(async()=>{
   const ok=await reviewFile(id,item,latest?.id??0,op,memo).catch(()=>false);
   if(ok)setMemo("");
   setNotice(ok?"تم تسجيل القرار.":"تعذّر الحفظ. راجع آخر قرار والصلاحيات.");
  });
 }
 const needsReplacement=["replace","rejected"].includes(latest?.action);
 return <section id={targetId(id,item)} aria-label={label} className={"grid min-w-0 gap-2 rounded-xl border p-3 text-sm [overflow-wrap:anywhere] "+(needsReplacement?"border-amber-300 bg-amber-50":"bg-white")}>
  <div className="relative h-0">{events.map(e=><span key={e.id} id={targetId(id,"file"+e.id)} className="absolute scroll-mt-24"/>)}</div>
  {revised&&<p className="text-primary">أُعيد للمراجعة · {new Date(latest.date).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})} · {events.find(e=>e.action==="replace"||e.action==="rejected")?.reason}</p>}
  <div className="flex flex-wrap items-center justify-between gap-2"><strong>{label} · {["card","degree"].includes(item)?"مطلوب":"اختياري"}</strong>
   <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900">{actions[latest?.action??"submitted"]}</span></div>
  <div className={revised?"grid min-w-0 gap-2 sm:grid-cols-2":"grid min-w-0"}>
  {ordered.map((file,i)=><div key={file.id} className={"flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border-b p-2 "+(revised&&file.id===latest.id?"bg-emerald-50":"")}>
   <span>{revised&&file.id===baseline?(approved?"آخر نسخة معتمدة · ":"التقديم السابق · "):revised&&file.id===latest.id?"النسخة الجديدة · ":i?"نسخة سابقة · ":""}<bdi>{file.name||label} · {file.ext?.toUpperCase()} · {Math.ceil((file.size??0)/1024)} KB</bdi></span>
   <DocumentPreview source={url(file.id)} label={label}/>
   {admin&&<a className="underline" download href={url(file.id)}>تنزيل</a>}
  </div>)}
  </div>
  {latest?.reason&&<p className="rounded-lg bg-amber-50 p-2">{latest.reason}</p>}
  {events.length>0&&<details><summary>سجل المستند ({events.length})</summary>{events.map(e=><p key={e.id}>{actions[e.action]} · {new Date(e.date).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})} {admin&&e.reviewer} {e.reason}</p>)}</details>}
  {!closed&&admin&&<fieldset disabled={busy} className="grid min-w-0 gap-2">
   <label>سبب التعديل أو الرفض · تعليق يظهر للمتقدم<input className="field" value={memo} maxLength={500} onChange={e=>setMemo(e.target.value)}/></label>
   <div className="flex flex-wrap gap-2">{["approved","replace","rejected"].map((op,i)=>
    <button key={op} type="button" disabled={latest?.action===op||op==="approved"&&needsReplacement} className="min-h-10 rounded-lg border px-3 font-semibold text-primary disabled:opacity-50" onClick={()=>decide(op)}>{[revised?"اعتماد التعديل":"اعتماد المستند",revised?"طلب تعديل مرة أخرى":"طلب تعديل","رفض المستند"][i]}</button>)}</div>
  </fieldset>}
  {!closed&&!admin&&["replace","rejected"].includes(latest?.action)&&<form onSubmit={e=>{
    e.preventDefault();
    const body=new FormData(e.currentTarget);
    body.set("id",id);body.set("item",item);body.set("previous",String(latest.id));
    start(async()=>{
     const res=await sendDocuments("/account/teacher/documents?replace=1",body,track).catch(()=>null);
     setNotice(res?.ok?"تم إرسال النسخة للمراجعة.":"تعذّر الإرسال. راجع الملف وحالة الطلب ثم أعد المحاولة.");
     if(res?.ok)router.refresh();
    });
   }}>
   <DocumentField name={item} label={"نسخة جديدة · "+label} required/>
   <button className="min-h-11 font-bold text-primary" disabled={busy}>إعادة إرسال التعديل للمراجعة</button>
  </form>}
  {busy&&<progress max={100} value={admin?undefined:progress} aria-label="جارٍ الحفظ"/>}<p role="status" className="empty:hidden">{notice}</p>
 </section>;
}
