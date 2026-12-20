"use client";

import Image from "next/image";
import {useEffect,useState} from "react";
import {createClient} from "@/lib/supabase/browser";

type Factor={id:string;friendly_name?:string};
const button="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground disabled:opacity-60";
export function Authenticator(){
 const [factors,setFactors]=useState<Factor[]|null>(null);
 const [setup,setSetup]=useState<{id:string;qr:string}>();
 const [selected,select]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState(false);
 const [remove,setRemove]=useState(false);
 useEffect(()=>{
   let active=true;
   void createClient().auth.mfa.listFactors().then(({data,error})=>{
     if(!active)return;
     if(error){setError(true);return;}
     setFactors(data.totp);
     select(data.totp[0]?.id??"");
   }).catch(()=>{if(active)setError(true);});
   return ()=>{active=false;};
 },[]);
 async function run(action:()=>Promise<void>){
   if(busy)return;
   setError(false);setBusy(true);
   try{await action();}catch{setError(true);}finally{setBusy(false);}
 }
 const mfa=()=>createClient().auth.mfa;
 return <div className="soft-card grid gap-4 p-5">
   {error&&<p role="alert">تعذر التحقق. راجع الرمز ووقت الجهاز أو أعد تحميل الصفحة.</p>}
   {!factors&&!error&&<p role="status">جارٍ تحميل وسائل التحقق…</p>}
   {factors?.length===0&&!setup&&<button className={button} disabled={busy} onClick={()=>run(async()=>{
     const api=mfa();
     const previous=await api.listFactors();
     if(previous.error)throw Error();
     for(const f of previous.data.all)if(f.factor_type==="totp"&&f.status==="unverified"&&f.friendly_name==="LiveSchool")
       await api.unenroll({factorId:f.id});
     const result=await api.enroll({factorType:"totp",friendlyName:"LiveSchool"});
     if(result.error)throw Error();
     setSetup({id:result.data.id,qr:result.data.totp.qr_code});select(result.data.id);
   })}>ربط تطبيق المصادقة</button>}
   {setup&&<><p>امسح الرمز بتطبيق المصادقة. لا تشاركه مع أي شخص. لن يكتمل التفعيل حتى تأكيد الرمز.</p>
     <Image unoptimized width={240} height={240} src={setup.qr} alt="رمز ربط تطبيق المصادقة" className="mx-auto max-w-full"/></>}
   {selected&&<form className="grid gap-3" onSubmit={event=>{
     event.preventDefault();
     const form=event.currentTarget;
     const code=String(new FormData(form).get("code")??"");
     form.reset();
     void run(async()=>{
       const api=mfa();
       const checked=await api.challengeAndVerify({factorId:selected,code});
       if(checked.error)throw Error();
       if(remove){
         const result=await api.unenroll({factorId:selected});
         if(result.error)throw Error();
         await createClient().auth.refreshSession();
       }
       window.location.replace("/account?from=login");
     });
   }}>
     {factors&&factors.length>1&&<label>جهاز التحقق<select className="field" value={selected}
       onChange={e=>select(e.target.value)}>{factors.map((f,i)=><option key={f.id} value={f.id}>{f.friendly_name||"جهاز "+(i+1)}</option>)}</select></label>}
     <label>رمز تطبيق المصادقة<input className="field" name="code" dir="ltr" autoComplete="one-time-code"
       required inputMode="numeric" pattern="[0-9]{6}" maxLength={6}/></label>
     {!setup&&<label><input type="checkbox" checked={remove} onChange={e=>setRemove(e.target.checked)}/> إزالة الجهاز بعد التحقق. إذا كانت السياسة إلزامية فسيُطلب ربط جهاز جديد.</label>}
     <button className={button} disabled={busy}>{remove?"تأكيد إزالة الجهاز":"تأكيد الرمز"}</button>
   </form>}
   <p>إذا فقدت الجهاز تواصل مع الإدارة للتحقق من هويتك واستعادة الوصول. لا ترسل رمزك للدعم.</p>
   <button disabled={busy} className="min-h-11 underline" onClick={()=>run(async()=>{
     if((await createClient().auth.signOut({scope:"local"})).error)throw Error();
     window.location.replace("/login");
   })}>تسجيل الخروج من هذا الجهاز</button>
 </div>;
}

export function SecurityPolicy({mandatory,audience="teacher"}:{mandatory:boolean;audience?:"teacher"|"student"}){
 const [status,setStatus]=useState("");
 const students=audience==="student";
 const label=students?"الطلاب":"المدرسين";
 return <section className="soft-card grid gap-3 p-4"><h2>{students?"التحقق بخطوتين للطلاب":"التحقق بخطوتين للمدرسين"}</h2>
   <p>الحالة الحالية {mandatory?"إلزامي":"اختياري"}</p>
   <p>يتطلب التغيير تحقق المسؤول بتطبيق المصادقة.</p>
   <button className={button} disabled={status==="pending"} onClick={async()=>{
     if(!window.confirm(mandatory?`جعل التحقق اختياريًا لكل ${label}؟ ستبقى الأجهزة المربوطة فعالة.`:`سيُطلب من جميع ${label} ربط تطبيق المصادقة أو إدخال الرمز قبل المتابعة. هل تؤكد الإلزام؟`))return;
     setStatus("pending");
     try{
       const api=createClient();
       const {data}=students?await api.rpc("set_student_mfa",{p_required:!mandatory})
         :await api.rpc("set_teacher_mfa",{p_required:!mandatory});
       if(data===true){window.location.reload();return;}
     }catch{}
     setStatus("failed");
   }}>{mandatory?`جعل التحقق اختياريًا لكل ${label}`:`إلزام جميع ${label} بالتحقق`}</button>
   {status==="failed"&&<p role="alert">لم تتغير السياسة. تحقق من صلاحيتك ومستوى الجلسة.</p>}
 </section>;
}
