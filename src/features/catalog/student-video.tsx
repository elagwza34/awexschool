"use client";

import {useEffect,useRef,useState} from "react";
import {createClient} from "@/lib/supabase/browser";

export function StudentVideo({course,lesson,asset,url}:{course:string;lesson:string;asset:string;url:string}){
 const player=useRef<HTMLVideoElement>(null);
 const [notice,setNotice]=useState("");
 useEffect(()=>{
   const video=player.current;
   if(!video)return;
   const client=createClient();
   const params={p_course:course,p_lesson:lesson,p_asset:asset};
   let revision=0, last=0, ready=false, busy=false, disposed=false, queued=false;
   const save=async()=>{
     if(!ready||disposed||!Number.isFinite(video.currentTime))return;
     if(busy){queued=true;return;}
     const ms=Math.floor(video.currentTime*1000);
     if(ms===last)return;
     busy=true;
     try{
       const result=await client.rpc("lesson_bookmark",{...params,p_ms:ms,p_revision:revision});
       if(disposed)return;
       if(result.error?.message==="stale_position"){
         ready=false;
         setNotice("تغيّر موضع الفيديو في جلسة أخرى. أعد تحميل الصفحة للمزامنة.");
       }else if(result.error||!result.data){
         setNotice("تعذّر حفظ الموضع. ستُعاد المحاولة عند الاتصال.");
       }else{
         revision=result.data.revision;
         last=ms;
         setNotice("");
       }
     }finally{
       busy=false;
       if(queued){queued=false;void save();}
     }
   };
   const tick=()=>{if(Math.abs(video.currentTime*1000-last)>=10000)void save();};
   const hide=()=>{if(document.hidden)void save();};
   const restore=async()=>{
     if(ready||disposed)return;
     const {data,error}=await client.rpc("lesson_bookmark",params);
     if(disposed||ready)return;
     if(error||!data){setNotice("تعذّر استعادة موضع الفيديو.");return;}
     revision=data.revision;
     last=data.ms;
     if(video.currentTime===0&&video.paused&&data.ms>0&&data.ms<video.duration*1000-1000)
       video.currentTime=data.ms/1000;
     ready=true;
     setNotice("");
   };
   const online=()=>{if(ready)void save();else if(video.readyState>=1)void restore();};
   video.addEventListener("loadedmetadata",restore);
   if(video.readyState>=1)void restore();
   video.addEventListener("timeupdate",tick);
   video.addEventListener("pause",save);
   window.addEventListener("online",online);
   document.addEventListener("visibilitychange",hide);
   return ()=>{
     void save();
     disposed=true;
     video.removeEventListener("loadedmetadata",restore);
     video.removeEventListener("timeupdate",tick);
     video.removeEventListener("pause",save);
     window.removeEventListener("online",online);
     document.removeEventListener("visibilitychange",hide);
   };
 },[course,lesson,asset]);
 return <>
   <video ref={player} className="w-full max-w-3xl" src={url} controls playsInline preload="metadata" aria-label="فيديو الدرس"/>
   {notice&&<p role="status">{notice}</p>}
 </>;
}
