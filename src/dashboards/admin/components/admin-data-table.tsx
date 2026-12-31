"use client";
import {ProfileBadge} from "@/features/teachers/profile-badge";
import { ResponsiveFilters } from "@/shared/components/ui/responsive-filters";
import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import { WhatsAppPhone } from "@/shared/components/whatsapp-phone";

import {useEffect,useId,useRef,useState,useTransition,type ReactNode} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {ArrowDown,ArrowUp,ArrowUpDown,Columns3,Download,Search,X,ChevronLeft,ChevronRight} from "lucide-react";
import {Dialog,DialogTrigger} from "@/shared/components/ui/dialog";
import type {directoryPage,Person} from "@/features/auth/admin-directory";
import {AdminPageSize,AdminStatus} from "./admin-records";
import {DirectoryDetails} from "./directory-details";
import {directoryExport} from "./directory-export";

type Page=Awaited<ReturnType<typeof directoryPage>>;
export type Entry=Person & {details:ReactNode;progress?:string;complete?:boolean;badge?:string;photo?:ReactNode;qualification?:string;experience?:string};
const roles:Record<string,string>={student:"طالب",parent:"ولي أمر",teacher:"مدرس",admin:"مشرف",manager:"مدير",customer_service:"خدمة العملاء",support:"الدعم"};
const states:Record<string,string>={active:"نشط",disabled:"موقوف",pending:"طلب جديد",accepted:"مقبول",rejected:"مرفوض"};
const filters={all:"كل الطلبات",new:"الطلبات الجديدة",review:"قيد المراجعة",activated:"المقبولة",rejected:"المرفوضة"};
const labels={name:"الاسم",state:"الحالة",progress:"تقدم المراجعة",subject:"التخصص",stages:"المراحل",roles:"الدور",email:"البريد الإلكتروني",phone:"الهاتف",profile:"الملف",qualification:"المؤهل",experience:"سنوات الخبرة",registered:"التسجيل",verified:"تأكيد البريد",last_seen:"آخر دخول",id:"المعرف"};
type Key=keyof typeof labels;
const date=(value:string)=>new Date(value).toLocaleDateString("ar-EG",{timeZone:"Africa/Cairo",day:"numeric",month:"short",year:"numeric"});
function display(row:Entry,k:Key):string{
 if(k==="roles")return row.roles?.split(",").map(r=>roles[r]??r).join("، ")||"—";
 if(k==="state")return row.badge??states[row.state]??row.state;
 if(k==="profile")return row.complete?"الملف مكتمل":row.profile==="complete"?"ملف مسجل":"غير متاح";
 if(k==="verified")return row.verified?"مؤكد":"غير مؤكد";
 if(k==="registered"||k==="last_seen")return row[k]?date(row[k]):"—";
 return String(row[k]??"—");
}
const button="inline-flex items-center justify-center gap-1.5 min-h-9 rounded-lg border bg-white px-3 text-xs font-bold hover:bg-secondary disabled:opacity-50";
export function AdminDataTable({tab,data,entries}:{tab:string;data:Omit<Page,"rows">;entries:Entry[]}){
 const apps=tab==="applications", teacher=tab==="teacher",reviews=tab==="reviews",academic=teacher||apps||reviews;
 const router=useRouter(),params=useSearchParams();
 const [busy,transition]=useTransition();
 const [hidden,hide]=useState<string[]>(["id","last_seen","verified","qualification","experience"]);
 const [selection,select]=useState<string[]>([]);
 const [open,setOpen]=useState(params.get("application")&&(apps||reviews)?params.get("application"):null);
 const search=useRef<HTMLInputElement>(null),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const hint=useId();
 const picker=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{
   const menu=picker.current;
   if(!menu)return;
   const outside=(event:Event)=>{if(menu.open&&!event.composedPath().includes(menu))menu.open=false};
   const escape=(event:KeyboardEvent)=>{
     if(menu.open&&event.key==="Escape"&&!event.defaultPrevented){
       menu.open=false;
       menu.querySelector("summary")?.focus();
     }
   };
   document.addEventListener("pointerdown",outside,true);
   document.addEventListener("focusin",outside,true);
   document.addEventListener("keydown",escape);
   return ()=>{
     clearTimeout(timer.current);
     document.removeEventListener("pointerdown",outside,true);
     document.removeEventListener("focusin",outside,true);
     document.removeEventListener("keydown",escape);
   };
 },[]);
 const columns=(Object.keys(labels) as Key[]).filter(k=>{
   if(k==="progress")return apps;
   if(["profile","qualification","experience"].includes(k))return teacher;
   if(["subject","stages"].includes(k))return academic;
   if(["roles","last_seen"].includes(k))return !apps&&!reviews;
   return true;
 });
 const label=(k:Key)=>(apps||reviews)&&k==="registered"?"تاريخ التقديم":apps&&k==="id"?"مرجع الطلب":labels[k];
 const visible=columns.filter(k=>!hidden.includes(k));
 const selected=entries.filter(e=>selection.includes(e.id));
 const pages=Math.max(1,Math.ceil(data.total/data.size));
 const change=(values:Record<string,string>,reset=false)=>{
   clearTimeout(timer.current);
   const query=new URLSearchParams(reset?"":params.toString());
   query.set("tab",apps||reviews?"teacher":tab);
   if(apps||reviews)query.set("view",tab);
   for(const key of ["application","message","created","page","status","blocked"])query.delete(key);
   if(reset&&search.current)search.current.value="";
   if(!reset&&search.current){
     const term=search.current.value.trim().slice(0,120);
     if(term)query.set("q",term);else query.delete("q");
   }
   for(const [key,value] of Object.entries(values))if(value)query.set(key,value);else query.delete(key);
   select([]);setOpen(null);
   transition(()=>router.replace("/admin/people?"+query,{scroll:false}));
 };
 const filterKeys=[...(apps?["filter"]:reviews?[]:tab==="archived"?["role"]:["state"]),...(academic?["subject","stage"]:[]),...(teacher?["profile"]:[]),"verified","from","until"];
 const values=Object.fromEntries(filterKeys.map(key=>[key,params.get(key)??""]));
 function download(excel:boolean){
   const keys=columns.filter(k=>["name","state","roles","stages","subject","registered"].includes(k));
   const output=directoryExport([keys.map(label),...selected.map(row=>keys.map(k=>display(row,k)))],excel);
   const link=document.createElement("a");
   link.href=URL.createObjectURL(new Blob([output],{type:excel?"application/xml":"text/csv;charset=utf-8"}));
   link.download="LiveSchool-"+tab+(excel?".xml":".csv");link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 }
 const active=["q","state","filter","subject","stage","role","profile","from","until","verified","application"].filter(k=>params.get(k)&&params.get(k)!=="all");
 return <section dir="rtl" aria-label={apps?"طلبات تقديم المدرسين":"دليل الحسابات"} aria-busy={busy} className="min-w-0 max-w-full rounded-xl border bg-white text-sm shadow-sm">
  <div className="relative flex flex-wrap items-center gap-2 border-b p-3">
   <div className="relative min-w-0 flex-[1_1_26rem]">
    <Search className="absolute start-3 top-3 size-4 text-muted-foreground"/>
    <input ref={search} defaultValue={params.get("q")??""} type="search" aria-label="البحث في الجدول" maxLength={120}
     className="h-10 w-full rounded-lg border bg-slate-50/60 ps-9 pe-8 text-sm" aria-describedby={hint} placeholder="بحث في الجدول"
     onKeyDown={e=>{if(e.key==="Enter")change({q:e.currentTarget.value.trim()})}}
     onChange={e=>{const q=e.target.value.trim();clearTimeout(timer.current);timer.current=setTimeout(()=>{if(search.current)change({q})},400)}}/>
    <p id={hint} className="mt-1 text-xs text-muted-foreground">ابحث بالاسم أو البريد الإلكتروني أو الهاتف أو المعرّف</p>
    <button className="absolute end-0 top-0 p-3" aria-label="مسح البحث" onClick={()=>{if(search.current)search.current.value="";change({q:""})}}><X size={15}/></button>
   </div>
   <details ref={picker} className="sm:relative">
    <summary className={button+" cursor-pointer"}><Columns3 size={15}/>الأعمدة</summary>
    <div className="absolute inset-x-3 z-30 mt-1 grid max-h-[min(18rem,45dvh)] overflow-auto overscroll-contain rounded-lg border bg-white p-2 shadow-lg sm:inset-x-auto sm:start-0 sm:w-48">
    {columns.map(k=><label key={k} className="flex min-h-10 items-center gap-2 p-1.5"><input type="checkbox" disabled={k==="name"} checked={!hidden.includes(k)}
     onChange={()=>hide(hidden.includes(k)?hidden.filter(x=>x!==k):[...hidden,k])}/>{label(k)}</label>)}</div>
   </details>
   <button className={button} disabled={!selected.length||busy} onClick={()=>download(false)}><Download size={14}/>CSV</button>
   <button className={button} disabled={!selected.length||busy} onClick={()=>download(true)}>Excel</button>
   <span className="text-xs text-muted-foreground">{selected.length} محدد</span>
  </div>
  <div className="flex flex-wrap items-center gap-2 border-b p-3">
   <ResponsiveFilters values={values} apply={patch=>change(patch)}>
   {(draft,update,compact)=>{
 const pick=(key:string,title:string,options:Record<string,string>)=>
   <select aria-label={title} className="max-w-48 rounded-lg border bg-white px-2 py-2 text-xs" value={draft[key]??""} onChange={e=>update({[key]:e.target.value})}>
    <option value="">{title}</option>{Object.entries(options).map(([value,text])=><option key={value} value={value}>{text}</option>)}
   </select>;
 return <>
{apps?<ScrollableTabs aria-label="حالة الطلب" className="flex gap-1">{Object.entries(filters).map(([key,text])=>
    <button key={key} aria-current={(draft.filter==="pending"?"new":draft.filter==="accepted"?"activated":draft.filter||"all")===key?"page":undefined} className={button+" aria-[current=page]:bg-primary aria-[current=page]:text-white"} onClick={()=>update({filter:key==="all"?"":key})}>{text}</button>)}</ScrollableTabs>
    :reviews?null:tab==="archived"?pick("role","كل الأدوار",roles):pick("state","حالة الحساب",teacher?{active:"نشط",disabled:"موقوف",pending:"معلّق"}:{active:"نشط",pending:"معلّق"})}
   {academic&&pick("subject","كل التخصصات",Object.fromEntries(data.subjects.map(s=>[s.id,s.name])))}
   {academic&&pick("stage","كل المراحل",Object.fromEntries(data.stages.map(s=>[s.id,s.name])))}
   {teacher&&pick("profile","حالة الملف",{complete:"ملف مسجل",missing:"غير متاح"})}
   {pick("verified","تأكيد البريد",{yes:"مؤكد",no:"غير مؤكد"})}
   {["from","until"].map((k,i)=><label key={k} className="flex items-center gap-1 text-xs">{i?"إلى":"من"}
    <input className="min-w-0 rounded-lg border px-1 py-2" type="date" value={draft[k]??""} onChange={e=>update({[k]:e.target.value})}/></label>)}
{!compact&&!!active.length&&<button className="text-xs font-bold text-primary underline" onClick={()=>change({},true)}>مسح الفلاتر ({active.length})</button>}
   </>}}
   </ResponsiveFilters>
  </div>
  {busy&&<div role="status" className="p-2 text-center text-primary">جارٍ تحميل النتائج…</div>}
  {data.error?<p role="alert" className="p-5 text-destructive">تعذر تحميل البيانات. <button onClick={()=>router.refresh()}>إعادة المحاولة</button></p>:
  !entries.length?<p role="status" className="p-8 text-center">لا توجد نتائج مطابقة.</p>:
  <div tabIndex={0} role="region" aria-label="نتائج البحث" className="max-h-[62dvh] overflow-auto overscroll-contain">
   <table className="w-full border-separate border-spacing-0 whitespace-nowrap text-start text-[13px]">
    <thead><tr className="[&>th]:sticky [&>th]:top-0 [&>th]:z-10 [&>th]:border-b [&>th]:bg-emerald-50 [&>th]:px-3 [&>th]:py-3 [&>th]:text-start [&>th]:text-emerald-950">
     <th scope="col"><input type="checkbox" aria-label="تحديد الصفحة للتصدير" checked={selected.length===entries.length}
       ref={node=>{if(node)node.indeterminate=!!selected.length&&selected.length<entries.length}}
       onChange={e=>select(e.target.checked?entries.map(r=>r.id):[])}/></th>
     {visible.map(k=>{const sorted=data.sort===k,Icon=sorted?(data.ascending?ArrowUp:ArrowDown):ArrowUpDown;
       return <th key={k} scope="col" aria-sort={sorted?data.ascending?"ascending":"descending":undefined}>
        {["progress","qualification","experience"].includes(k)?label(k):<button className="flex items-center gap-1" onClick={()=>change({sort:k,dir:sorted&&data.ascending?"desc":"asc"})}>{label(k)}<Icon size={13}/></button>}</th>})}
     <th scope="col" className="left-0 z-20! w-px border-r">الإجراءات</th>
    </tr></thead>
    <tbody>{entries.map(row=><tr key={row.id} className="group hover:bg-emerald-50/60 [&>td]:border-b [&>td]:px-3 [&>td]:py-1.5">
     <td><input type="checkbox" aria-label={"تحديد "+row.name} checked={selection.includes(row.id)} onChange={e=>select(e.target.checked?[...selection,row.id]:selection.filter(id=>id!==row.id))}/></td>
     {visible.map(k=><td key={k} title={display(row,k)}>
      {k==="name"?<div className="flex items-center gap-2 font-bold">{row.photo??<span className="grid size-7 place-items-center rounded-full bg-emerald-100 text-emerald-900">{row.name?.[0]}</span>}<span className="max-w-52 truncate">{row.name}</span>{row.complete&&<ProfileBadge/>}</div>:
       k==="phone"?<WhatsAppPhone phone={display(row,k)}/>:k==="state"?<AdminStatus tone={["disabled","rejected"].includes(row.state)?"error":row.state==="pending"?"pending":"success"}>{display(row,k)}</AdminStatus>:
       <bdi className="block max-w-60 truncate">{display(row,k)}</bdi>}
     </td>)}
     <td className="sticky left-0 w-px border-r bg-white group-hover:bg-emerald-50">
      <Dialog open={open===row.id} onOpenChange={value=>setOpen(value?row.id:null)}>
       <DialogTrigger asChild><button className="min-h-8 rounded-md border border-primary/30 px-2 text-xs font-bold text-primary hover:bg-primary hover:text-white">عرض التفاصيل</button></DialogTrigger>
       <DirectoryDetails complete={row.complete} name={row.name} id={row.id} status={display(row,"state")} state={row.state}
        photo={row.photo} tab={tab} date={date(row.registered)}
        fields={columns.flatMap(k=>k==="name"||k==="state"||k==="registered"||k==="id"||k==="progress"
          ?[]:[{key:k,label:label(k),value:display(row,k)}])}>
        {row.details}
       </DirectoryDetails>
      </Dialog>
     </td>
    </tr>)}</tbody>
   </table>
  </div>}
  <footer className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
   <span aria-live="polite">{data.error?"—":data.total+" نتيجة"}</span>
   <AdminPageSize size={data.size} onChange={size=>change({size})}/>
   <div className="flex items-center gap-2"><button className={button} disabled={busy||data.page<=1} onClick={()=>change({page:String(data.page-1)})}><ChevronRight size={14}/>السابق</button>
   {data.page} / {pages}
   <button className={button} disabled={busy||data.page>=pages} onClick={()=>change({page:String(data.page+1)})}>التالي<ChevronLeft size={14}/></button></div>
  </footer>
 </section>
}
