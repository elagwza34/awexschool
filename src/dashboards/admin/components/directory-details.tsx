"use client";
import {ProfileBadge} from "@/features/teachers/profile-badge";
import { WhatsAppPhone } from "@/shared/components/whatsapp-phone";


import {useState, type ReactNode} from "react";
import {BadgeCheck, BookOpen, CalendarDays, Check, Clock3, Copy, GraduationCap, IdCard, Layers3, Mail, Phone, ShieldCheck, UserRound, X} from "lucide-react";
import {DialogClose, DialogContent, DialogDescription, DialogTitle} from "@/shared/components/ui/dialog";
import {cn} from "@/shared/utils/class-names";

const icons = {email:Mail,phone:Phone,roles:ShieldCheck,subject:BookOpen,stages:Layers3,
  verified:BadgeCheck,profile:UserRound,qualification:GraduationCap,experience:IdCard,last_seen:Clock3};

type Field = {key:keyof typeof icons; label:string; value:string};
type Props = {
  complete?:boolean;name:string; id:string; photo?:ReactNode; status:string; state:string;
  date:string; tab:string; fields:Field[]; children:ReactNode;
};

function Reference({id,label}:{id:string;label:string}) {
  const [result,setResult]=useState("");
  async function copy(){
    try {
      await navigator.clipboard.writeText(id);
      setResult("تم النسخ");
    } catch {
      setResult("حدّد الرقم لنسخه");
    }
  }
  return <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
    <span>{label}</span>
    <bdi dir="ltr" className="select-all break-all font-mono text-[11px] text-slate-600">{id}</bdi>
    <button type="button" onClick={copy} aria-label={"نسخ "+label} className="inline-flex min-h-7 items-center gap-1 rounded px-1 text-primary hover:bg-emerald-50">
      {result==="تم النسخ"?<Check size={14}/>:<Copy size={14}/>}<span role="status">{result}</span>
    </button>
  </div>;
}

export function DirectoryDetails({name,complete,id,photo,status,state,date,tab,fields,children}:Props) {
  const application=tab==="applications";
  const request=application||tab==="reviews";
  const title=application?"طلب تدريس":request?"طلب تعديل الملف المهني":"تفاصيل الحساب";
  const tone=state==="pending"?"bg-amber-50 text-amber-900 ring-amber-200":
    ["rejected","disabled"].includes(state)?"bg-rose-50 text-rose-800 ring-rose-200":"bg-emerald-50 text-emerald-800 ring-emerald-200";
  return <DialogContent dir="rtl" showCloseButton={false} className={cn(
    "grid max-h-[94dvh] max-w-[calc(100%-1rem)] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-0 overflow-hidden rounded-2xl border-0 bg-white p-0 text-start shadow-2xl [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-primary",
    application?"sm:max-w-[min(66rem,95vw)]":"sm:max-w-[min(48rem,95vw)]"
  )}>
    <header className="flex items-center gap-3 border-b border-emerald-900/10 bg-gradient-to-l from-emerald-50 to-white px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
      <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-2xl bg-primary text-lg font-bold text-white shadow-sm sm:size-14 [&_img]:size-14! [&_span>span]:size-14! [&_span>span]:text-lg!">
        {photo??name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join(" ")}
      </div>
      <div className="min-w-0 flex-1">
        <DialogDescription className="mb-1 flex flex-wrap items-center gap-x-2 text-xs font-semibold text-primary">
          {title}<span aria-hidden>·</span><CalendarDays size={13}/>{date}
        </DialogDescription>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <DialogTitle className="text-start text-lg font-bold leading-relaxed text-emerald-950 [overflow-wrap:anywhere] sm:text-xl">{name} {complete&&<ProfileBadge/>}</DialogTitle>
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset",tone)}>
            <span className="size-1.5 rounded-full bg-current"/>{status}
          </span>
        </div>
      </div>
      <DialogClose aria-label="إغلاق" className="grid size-10 shrink-0 place-items-center rounded-full border bg-white text-slate-600 hover:bg-slate-100"><X size={18}/></DialogClose>
    </header>
    <div className="min-h-0 overflow-y-auto overscroll-contain text-sm text-slate-800 [overflow-wrap:anywhere]">
      <div className="space-y-3 border-b px-4 py-3 sm:px-6 sm:py-4">
        <Reference id={id} label={request?"مرجع الطلب":"معرف الحساب"}/>
        <dl className={cn("grid grid-cols-2 gap-x-4 gap-y-4",application?"lg:grid-cols-[1.6fr_1fr_1fr_1fr_1fr]":"sm:grid-cols-3")}>
          {fields.map(({key,label,value})=>{
            const Icon=icons[key];
            return <div key={key} className={cn("min-w-0",key==="email"&&(application?"col-span-2 lg:col-span-1":"col-span-2 sm:col-span-1"))}>
              <dt className="mb-1 flex items-center gap-1.5 text-xs text-slate-500"><Icon size={15} className="text-primary"/>{label}</dt>
              <dd className="font-semibold leading-6">{key==="phone"?<WhatsAppPhone phone={value}/>:<bdi>{value}</bdi>}</dd>
            </div>;
          })}
        </dl>
      </div>
      <div className={application?"":"space-y-4 p-4 sm:p-6"}>{children}</div>
    </div>
  </DialogContent>;
}
