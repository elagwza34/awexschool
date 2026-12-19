"use client";

import { useEffect,useRef,useState } from "react";
import Script from "next/script";
import { beginGoogle,prepareGoogleButton } from "./google-actions";
import type { GoogleIntent } from "./google-flow";

type GoogleIdentity={
  initialize(options:{client_id:string;nonce:string;callback:(response:{credential:string})=>void}):void;
  renderButton(element:HTMLElement,options:Record<string,string|number>):void;
};

export function GoogleButton({intent,en,message,placement="top"}:{intent:GoogleIntent;en:boolean;message?:string;placement?:"top"|"bottom"}){
  const host=useRef<HTMLDivElement>(null);
  const [ready,setReady]=useState(false);
  const [fallback,setFallback]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const [pending,setPending]=useState(false);
  const [failed,setFailed]=useState(false);
  const busy=useRef(false);
  useEffect(()=>{
    if(fallback) return;
    if(!ready){
      const timeout=setTimeout(()=>setFallback(true),10000);
      return ()=>clearTimeout(timeout);
    }
    const element=host.current;
    if(!element) return;
    let active=true;
    async function accept({credential}:{credential:string},attemptId:string){
      if(!active||busy.current) return;
      busy.current=true;
      setPending(true);
      setFailed(false);
      try{
        const kind=document.querySelector<HTMLSelectElement>('select[name="kind"]')?.value;
        const result=await fetch("/account/google/callback",{
          method:"POST",headers:{"Content-Type":"application/json","X-Google-Attempt":attemptId},redirect:"error",
          body:JSON.stringify({credential,kind})
        });
        if(result.ok){
          const {path}=await result.json();
          if(typeof path==="string"&&new URL(path,location.origin).origin===location.origin){
            location.assign(path);
            return;
          }
        }
      }catch{/* Do not log credentials or provider errors. */}
      busy.current=false;
      setPending(false);
      setFailed(true);
      setAttempt(n=>n+1);
    }
    const timeout=setTimeout(()=>setFallback(true),10000);
    prepareGoogleButton(intent,en).then(config=>{
      if(!active) return;
      const id=(window as Window & {google?:{accounts:{id:GoogleIdentity}}}).google?.accounts.id;
      if(!config||!id){setFallback(true);return;}
      id.initialize({client_id:config.clientId,nonce:config.nonce,callback:response=>accept(response,config.attemptId)});
      id.renderButton(element,{theme:"outline",size:"large",shape:"pill",text:"continue_with",
        locale:en?"en":"ar",width:Math.min(element.clientWidth,400)});
      clearTimeout(timeout);
    }).catch(()=>{if(active)setFallback(true);});
    const refresh=setTimeout(()=>{if(!busy.current)setAttempt(n=>n+1);},540000);
    return ()=>{active=false;clearTimeout(timeout);clearTimeout(refresh);element.replaceChildren();};
  },[ready,fallback,intent,en,attempt]);
  useEffect(()=>{
    function resume(){busy.current=false;setPending(false);}
    window.addEventListener("pageshow",resume);
    return ()=>window.removeEventListener("pageshow",resume);
  },[]);
  async function start(){
    if(busy.current) return;
    busy.current=true;
    setPending(true);
    setFailed(false);
    const selected=document.querySelector<HTMLSelectElement>('select[name="kind"]')?.value;
    const choice=intent==="register"&&(selected==="student"||selected==="parent"||selected==="teacher_applicant")?selected:intent;
    try{
      const url=await beginGoogle(choice,en);
      if(url){window.location.assign(url);return;}
    }catch{/* Never display provider details. */}
    busy.current=false;
    setPending(false);
    setFailed(true);
  }
  const separator=<div className="flex items-center gap-3 text-sm text-muted-foreground"><hr className="flex-1"/>{en?"or":"أو"}<hr className="flex-1"/></div>;
  return <div lang={en?"en":"ar"} dir={en?"ltr":"rtl"} className={placement==="bottom"?"mt-3 grid gap-3":"mb-4 grid gap-3"}>
    {placement==="bottom"&&separator}
    {/* Google validates the embedding origin when it loads the button iframe. */}
    <meta name="referrer" content="strict-origin-when-cross-origin"/>
    <Script src="https://accounts.google.com/gsi/client" onReady={()=>setReady(true)} onError={()=>setFallback(true)}/>
    {!fallback&&<div ref={host} className="flex min-h-11 w-full min-w-0 justify-center" aria-busy={pending}/>}
    {pending&&!fallback&&<span role="status">{en?"Connecting…":"جارٍ الاتصال…"}</span>}
    {fallback&&<button type="button" aria-busy={pending} disabled={pending} onClick={start}
      className="flex min-h-11 w-full items-center gap-3 rounded-full border border-[#747775] bg-white px-4 text-sm font-medium text-[#1f1f1f] hover:bg-[#f8fafd] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60">
      <svg viewBox="0 0 48 48" className="size-5 shrink-0" aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/>
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65Z"/>
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.28-3.14.76-4.59l-7.98-6.19A23.76 23.76 0 0 0 0 24c0 3.88.93 7.54 2.56 10.78l7.97-6.19Z"/>
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.31-8.16 2.31-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/>
      </svg>
      <span className="flex-1 pe-8">{pending?(en?"Connecting…":"جارٍ الاتصال…"):(en?"Continue with Google":"المتابعة باستخدام Google")}</span>
    </button>}
    <div className="flex flex-wrap justify-center gap-x-4 text-sm">
      <a className="underline" href="/terms" target="_blank" rel="noreferrer">{en?"Terms of use":"شروط الاستخدام"}</a>
      <a className="underline" href="/privacy" target="_blank" rel="noreferrer">{en?"Privacy policy":"سياسة الخصوصية"}</a>
    </div>
    {(failed||message==="google-error")?<p role="alert">{en?"Google sign-in failed. Please try again.":"تعذر الدخول باستخدام Google. أعد المحاولة أو استخدم البريد الإلكتروني."}</p>:
      message==="google-cancel"&&<p role="status">{en?"Sign-in cancelled.":"تم إلغاء تسجيل الدخول."}</p>}
    {placement==="top"&&separator}
  </div>;
}
