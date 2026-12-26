"use client";
import {useRef,useState,useTransition,type ReactNode} from "react";
import {useRouter,useSearchParams} from "next/navigation";
import {ArrowDown,ArrowUp,ArrowUpDown,Columns3,Download,Search,X,ChevronLeft,ChevronRight} from "lucide-react";
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle,DialogTrigger} from "@/shared/components/ui/dialog";
import type {directoryPage,Person} from "@/features/auth/admin-directory";
import {directoryExport} from "./directory-export";

type Page=Awaited<ReturnType<typeof directoryPage>>;
export type Entry=Person & {details:ReactNode;progress?:string;badge?:string;photo?:ReactNode;qualification?:string;experience?:string};
const roles:Record<string,string>={student:"طالب",parent:"ولي أمر",teacher:"مدرس",admin:"مشرف",manager:"مدير",customer_service:"خدمة العملاء",support:"الدعم"};
const states:Record<string,string>={active:"نشط",disabled:"موقوف",pending:"قيد المراجعة",accepted:"مقبول",rejected:"مرفوض"};
const filters={all:"كل الطلبات",pending:"قيد المراجعة",accepted:"المقبولة",rejected:"المرفوضة"};
const labels={name:"الاسم",state:"الحالة",progress:"تقدم المراجعة",subject:"التخصص",stages:"المراحل",roles:"الدور",email:"البريد الإلكتروني",phone:"الهاتف",profile:"الملف",qualification:"المؤهل",experience:"سنوات الخبرة",registered:"التسجيل",verified:"تأكيد البريد",last_seen:"آخر دخول",id:"المعرف"};
type Key=keyof typeof labels;
const date=(value:string)=>new Date(value).toLocaleDateString("ar-EG",{timeZone:"Africa/Cairo",day:"numeric",month:"short",year:"numeric"});
function display(row:Entry,k:Key):string{
 if(k==="roles")return row.roles?.split(",").map(r=>roles[r]??r).join("، ")||"—";
 if(k==="state")return row.badge??states[row.state]??row.state;
 if(k==="profile")return row.profile==="complete"?"متاح":"غير مكتمل";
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
 const [open,setOpen]=useState(params.get("application")&&apps?params.get("application"):null);
 const search=useRef<HTMLInputElement>(null),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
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
   if(!reset&&search.current?.value.trim())query.set("q",search.current.value.trim().slice(0,120));
   for(const [key,value] of Object.entries(values))if(value)query.set(key,value);else query.delete(key);
   select([]);setOpen(null);
   transition(()=>router.replace("/admin/people?"+query,{scroll:false}));
 };
 const pick=(key:string,title:string,options:Record<string,string>)=>
   <select aria-label={title} className="max-w-48 rounded-lg border bg-white px-2 py-2 text-xs" value={params.get(key)??""} onChange={e=>change({[key]:e.target.value})}>
    <option value="">{title}</option>{Object.entries(options).map(([value,text])=><option key={value} value={value}>{text}</option>)}
   </select>;
 function download(excel:boolean){
   const keys=columns.filter(k=>["name","state","roles","stages","subject","registered"].includes(k));
   const output=directoryExport([keys.map(label),...selected.map(row=>keys.map(k=>display(row,k)))],excel);
   const link=document.createElement("a");
   link.href=URL.createObjectURL(new Blob([output],{type:excel?"application/xml":"text/csv;charset=utf-8"}));
   link.download="LiveSchool-"+tab+(excel?".xml":".csv");link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 }
 const active=["q","state","filter","subject","stage","role","profile","from","until","verified","application"].filter(k=>params.get(k)&&params.get(k)!=="all");
 return <section dir="rtl" aria-label={apps?"طلبات تقديم المدرسين":"دليل الحسابات"} aria-busy={busy} className="min-w-0 max-w-full rounded-xl border bg-white text-sm shadow-sm">
  <div className="flex flex-wrap items-center gap-2 border-b p-3">
   <div className="relative min-w-0 flex-[1_1_26rem]">
    <Search className="absolute start-3 top-3 size-4 text-muted-foreground"/>
    <input ref={search} defaultValue={params.get("q")??""} type="search" aria-label="البحث في الجدول" maxLength={120}
     className="h-10 w-full rounded-lg border bg-slate-50/60 ps-9 pe-8 text-sm" placeholder="البحث بالاسم أو البريد الإلكتروني أو الهاتف أو المعرف..."
     onKeyDown={e=>{if(e.key==="Enter")change({q:e.currentTarget.value.trim()})}}
     onChange={e=>{const q=e.target.value.trim();clearTimeout(timer.current);timer.current=setTimeout(()=>{if(search.current)change({q})},400)}}/>
    <button className="absolute end-0 top-0 p-3" aria-label="مسح البحث" onClick={()=>{if(search.current)search.current.value="";change({q:""})}}><X size={15}/></button>
   </div>
   <details className="relative">
    <summary className={button+" cursor-pointer"}><Columns3 size={15}/>الأعمدة</summary>
    <div className="absolute end-0 z-30 mt-1 grid max-h-72 w-48 overflow-auto rounded-lg border bg-white p-2 shadow-lg">
    {columns.map(k=><label key={k} className="flex gap-2 p-1.5"><input type="checkbox" disabled={k==="name"} checked={!hidden.includes(k)}
     onChange={()=>hide(hidden.includes(k)?hidden.filter(x=>x!==k):[...hidden,k])}/>{label(k)}</label>)}</div>
   </details>
   <button className={button} disabled={!selected.length||busy} onClick={()=>download(false)}><Download size={14}/>CSV</button>
   <button className={button} disabled={!selected.length||busy} onClick={()=>download(true)}>Excel</button>
   <span className="text-xs text-muted-foreground">{selected.length} محدد</span>
  </div>
  <div className="flex flex-wrap items-center gap-2 border-b p-3">
   {apps?<nav aria-label="حالة الطلب" className="flex flex-wrap gap-1">{Object.entries(filters).map(([key,text])=>
    <button key={key} aria-current={(params.get("filter")||"all")===key?"page":undefined} className={button+" aria-[current=page]:bg-primary aria-[current=page]:text-white"} onClick={()=>change({filter:key})}>{text}</button>)}</nav>
    :reviews?null:tab==="archived"?pick("role","كل الأدوار",roles):pick("state","حالة الحساب",teacher?{active:"نشط",disabled:"موقوف",pending:"معلّق"}:{active:"نشط",pending:"معلّق"})}
   {academic&&pick("subject","كل التخصصات",Object.fromEntries(data.subjects.map(s=>[s.id,s.name])))}
   {academic&&pick("stage","كل المراحل",Object.fromEntries(data.stages.map(s=>[s.id,s.name])))}
   {teacher&&pick("profile","حالة الملف",{complete:"متاح",missing:"غير مكتمل"})}
   {pick("verified","تأكيد البريد",{yes:"مؤكد",no:"غير مؤكد"})}
   {["from","until"].map((k,i)=><label key={k} className="flex items-center gap-1 text-xs">{i?"إلى":"من"}
    <input className="min-w-0 rounded-lg border px-1 py-2" type="date" value={params.get(k)??""} onChange={e=>change({[k]:e.target.value})}/></label>)}
   {!!active.length&&<button className="text-xs font-bold text-primary underline" onClick={()=>change({},true)}>مسح الفلاتر ({active.length})</button>}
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
      {k==="name"?<div className="flex items-center gap-2 font-bold">{row.photo??<span className="grid size-7 place-items-center rounded-full bg-emerald-100 text-emerald-900">{row.name?.[0]}</span>}<span className="max-w-52 truncate">{row.name}</span></div>:
       k==="state"?<span className={"rounded-full px-2 py-1 text-xs font-bold "+(["disabled","rejected"].includes(row.state)?"bg-rose-50 text-rose-800":row.state==="pending"?"bg-amber-50 text-amber-900":"bg-emerald-50 text-emerald-800")}>{display(row,k)}</span>:
       <bdi className="block max-w-60 truncate">{display(row,k)}</bdi>}
     </td>)}
     <td className="sticky left-0 w-px border-r bg-white group-hover:bg-emerald-50">
      <Dialog open={open===row.id} onOpenChange={value=>setOpen(value?row.id:null)}>
       <DialogTrigger asChild><button className="min-h-8 rounded-md border border-primary/30 px-2 text-xs font-bold text-primary hover:bg-primary hover:text-white">عرض التفاصيل</button></DialogTrigger>
       <DialogContent dir="rtl" className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] min-w-0 overflow-y-auto break-words p-4 sm:max-w-4xl sm:p-6">
        <DialogHeader className="min-w-0 pe-7 text-start sm:text-start">
         <DialogTitle>{row.name} · {display(row,"state")}</DialogTitle>
         <DialogDescription className="break-all text-start">{label("id")} <bdi>{row.id}</bdi> · {date(row.registered)}</DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 text-sm">
         <div className="flex flex-wrap gap-x-5 gap-y-1 rounded-lg bg-emerald-50 p-3">{columns.filter(k=>!["name","state","registered","id"].includes(k)).map(k=><span key={k} className="min-w-0 break-all">{label(k)} · <bdi>{display(row,k)}</bdi></span>)}</div>
         {row.details}
        </div>
       </DialogContent>
      </Dialog>
     </td>
    </tr>)}</tbody>
   </table>
  </div>}
  <footer className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
   <span aria-live="polite">{data.error?"—":data.total+" نتيجة"}</span>
   <label>عدد الصفوف <select className="rounded-md border p-1.5" value={data.size} onChange={e=>change({size:e.target.value})}>{[10,25,50,100].map(n=><option key={n}>{n}</option>)}</select></label>
   <div className="flex items-center gap-2"><button className={button} disabled={busy||data.page<=1} onClick={()=>change({page:String(data.page-1)})}><ChevronRight size={14}/>السابق</button>
   {data.page} / {pages}
   <button className={button} disabled={busy||data.page>=pages} onClick={()=>change({page:String(data.page+1)})}>التالي<ChevronLeft size={14}/></button></div>
  </footer>
 </section>
}
