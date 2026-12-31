"use client";

import {RequiredProgress} from "@/features/teachers/required-progress";
import {TeacherPhone,TeacherPhoto} from "@/features/teachers/teacher-contact";
import { ApplicationFields, type TeachingOptions } from "@/features/teachers/application-fields";
import { useActionState, useState } from "react";
import { Check } from "lucide-react";
import { AuthCard } from "./auth-card";
import { AuthSubmit } from "./form-controls";
import { completeGoogle } from "./google-actions";
import { registrationPhonePattern } from "./registration";

const roles = [
  {id:"student", ar:"طالب", en:"Student", background:"#e0efff", jacket:"#3369ad"},
  {id:"parent", ar:"ولي أمر", en:"Parent", background:"#fff0d4", jacket:"#a55326"},
  {id:"teacher_applicant", ar:"مدرس", en:"Teacher", background:"#d7f4e6", jacket:"#206655"},
] as const;

function Portrait({role}:{role:typeof roles[number]}) {
  return <svg aria-hidden="true" viewBox="0 0 80 80" className="aspect-square w-4/5 max-w-20 rounded-full">
    <rect width="80" height="80" fill={role.background}/>
    <path fill={role.jacket} d="M9 80q2-25 31-25t31 25"/>
    <path fill="#fff" d="M27 57l13 19 13-19-13-3z"/>
    <path fill="#d78e68" d="M34 46h12v13l-6 5-6-5z"/>
    <path fill="#332a32" d="M22 38V28a18 17 0 0136 0v10z"/>
    <path fill="#f2b88d" d="M24 33q10 0 15-9 5 8 17 9v5a16 17 0 01-32 0z"/>
    <g fill="#302635"><circle cx="34" cy="37" r="1.6"/><circle cx="46" cy="37" r="1.6"/></g>
    <path d="M36 45q4 4 8 0" stroke="#934a3f" strokeWidth="2" strokeLinecap="round" fill="none"/>
    {role.id==="student"&&<g>
      <path fill="#233e65" d="M19 24V13h42v11q-21-7-42 0"/>
      <path fill="#375c8d" d="M6 13L40 2l34 11-34 10z"/>
      <path d="M40 12l26 4v13" fill="none" stroke="#edb52c" strokeWidth="2.5"/>
      <circle cx="66" cy="30" r="3" fill="#edb52c"/>
    </g>}
    {role.id==="parent"&&<g>
      <path fill="#643831" d="M24 39q5 12 16 12t16-12q-1 18-16 18T24 39"/>
      <path fill="#44928d" d="M42 80q0-13 18-13t18 13"/>
      <circle cx="60" cy="59" r="12" fill="#ffcea0"/>
      <path fill="#422f29" d="M48 59q-1-13 12-13t12 13l-9-6q-5 5-15 6"/>
      <g fill="#372824"><circle cx="56" cy="60" r="1.2"/><circle cx="65" cy="60" r="1.2"/></g>
      <path d="M57 65q3 3 6 0" fill="none" stroke="#934a3f" strokeWidth="1.5"/>
    </g>}
    {role.id==="teacher_applicant"&&<>
      <g stroke="#223e42" strokeWidth="2" fill="none">
        <circle cx="33" cy="37" r="5.5"/><circle cx="47" cy="37" r="5.5"/><path d="M38 37h4"/>
      </g>
      <path fill="#183e39" d="M36 63h8l-2 4 2 10-4 3-4-3 2-10z"/>
      <path stroke="white" strokeWidth="2" d="M51 70h9"/>
    </>}
  </svg>;
}

type Props=TeachingOptions & {en:boolean; intent?:string; invalid:boolean; name:string; email:string; terms:string; privacy:string};

export function GoogleAccountSetup({en,intent,invalid,name,email,terms,privacy,subjects,grades,stages}:Props) {
  const [kind,setKind]=useState(roles.find(role=>role.id===intent)?.id);
  const [consent,setConsent]=useState(false);
  const [profile,setProfile]=useState(false);
  const [error,save,pending]=useActionState(completeGoogle,"");
  const teacher=kind==="teacher_applicant";
  const available=!teacher||(subjects.length>0&&grades.length>0);
  const role=roles.find(item=>item.id===kind);
  const [fullName,setFullName]=useState(name.includes("@")?"":name);
  const [teacherName,setTeacherName]=useState("");
  const [phone,setPhone]=useState("");
  const title=en?"Choose account type":"اختر نوع الحساب";
  return <div lang={en?"en":"ar"} dir={en?"ltr":"rtl"}>
    {!profile?<AuthCard title={title}>
      <form key="choose" className="grid gap-5" onSubmit={event=>{
        event.preventDefault();
        if(kind&&consent)setProfile(true);
      }}>
        {invalid&&<p role="alert">{en?"Check your details and consent.":"راجع البيانات والموافقة على الشروط."}</p>}
        <fieldset className="grid min-w-0 grid-cols-3 gap-2 sm:gap-3">
          <legend className="sr-only">{title}</legend>
          {roles.map(role=><label key={role.id} className="relative min-w-0 cursor-pointer">
            <input className="peer sr-only" type="radio" name="kind" required value={role.id}
              checked={kind===role.id} onChange={()=>setKind(role.id)}/>
            <span className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl border-2 border-border bg-white px-1 py-2 text-sm font-bold transition-colors hover:border-emerald-600 peer-checked:border-primary peer-checked:bg-emerald-50 peer-checked:text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary sm:text-base">
              <Portrait role={role}/>{en?role.en:role.ar}
            </span>
            {kind===role.id&&<span aria-hidden="true" className="absolute -end-1 -top-1 grid size-5 place-items-center rounded-full bg-primary text-white"><Check size={14} strokeWidth={3}/></span>}
          </label>)}
        </fieldset>
        <div className="flex flex-wrap items-center gap-x-1 text-sm">
          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input className="size-5 accent-primary" type="checkbox" name="consent" required checked={consent} onChange={event=>setConsent(event.target.checked)}/>
            {en?"I agree to the":"أوافق على"}
          </label>
          <a className="underline" target="_blank" rel="noreferrer" href={terms}>{en?"terms":"الشروط"}</a>
          {en?"and":"و"} <a className="underline" target="_blank" rel="noreferrer" href={privacy}>{en?"privacy policy":"سياسة الخصوصية"}</a>
        </div>
        <button disabled={!kind||!consent} className="min-h-11 rounded-lg bg-primary font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{en?"Continue":"متابعة"}</button>
      </form>
    </AuthCard>:<main id="main-content" tabIndex={-1} className="site-header-width pt-26 pb-10">
      <section className="soft-card p-4 sm:p-6 lg:px-8" aria-labelledby="profile-title">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <h1 id="profile-title" className="text-xl font-bold sm:text-2xl">{en?"Complete your profile":"استكمال الملف الشخصي"}</h1>
          <div className="flex min-w-0 items-center gap-2">
          {role&&<span className="w-12"><Portrait role={role}/></span>}
          <div className="min-w-0"><strong>{en?role?.en:role?.ar}</strong>
            <p className="break-all text-sm text-muted-foreground"><bdi>{email}</bdi></p>
          </div>
          </div>
        </div>
        <form key="profile" action={save} onReset={event=>event.preventDefault()}
          className={"grid min-w-0 gap-x-5 gap-y-4 sm:grid-cols-2 [&_label]:min-w-0 "+(teacher&&available?"lg:grid-cols-3":"")}>
        <input type="hidden" name="lang" value={en?"en":"ar"}/>
        <input type="hidden" name="kind" value={kind}/>
        <input type="hidden" name="consent" value={consent?"yes":""}/>
        {teacher&&available&&<RequiredProgress en={en}/>}
        {teacher&&<TeacherPhoto en={en}/>}
        <label className="grid gap-2 text-sm font-semibold">{en?"Full name":"الاسم الكامل"}<input name="name" className="field" required minLength={2} maxLength={100} autoComplete={teacher?"off":"name"} value={teacher?teacherName:fullName} onChange={event=>(teacher?setTeacherName:setFullName)(event.target.value)}/></label>
        {teacher?<TeacherPhone en={en}/>: <label className="grid gap-2 text-sm font-semibold">{en?"Phone number":"رقم الهاتف"}<input name="phone" className="field" type="tel" dir="ltr" autoComplete="tel" maxLength={25} required pattern={registrationPhonePattern} value={phone} onChange={event=>setPhone(event.target.value)}/></label>}
        {teacher&&available&&<ApplicationFields wide stages={stages} subjects={subjects} grades={grades} en={en}/>}
        {!available&&<p className="col-span-full" role="alert">{en?"Teaching options could not be loaded. Please reload.":"تعذر تحميل المواد والصفوف. أعد تحميل الصفحة."}</p>}
        {error&&<p role="alert" className="col-span-full text-destructive">{error}</p>}
        <div className="col-span-full flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-end sm:gap-4 sm:[&>button]:w-auto sm:[&>button]:px-8">
        {available&&<AuthSubmit pending={en?"Saving…":"جارٍ الحفظ…"}>{teacher?(en?"Submit teaching application":"إرسال طلب الانضمام"):(en?"Save profile":"حفظ الملف الشخصي")}</AuthSubmit>}
        <button type="button" className="min-h-11 text-primary underline" disabled={pending} onClick={()=>setProfile(false)}>{en?"Back":"رجوع"}</button>
        </div>
        </form>
      </section>
    </main>}
  </div>;
}
