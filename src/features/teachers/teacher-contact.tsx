"use client";

import Image from "next/image";
import {Camera} from "lucide-react";
import {useEffect,useRef,useState} from "react";

export function TeacherPhone({en=false}:{en?:boolean}){
  return <label className="grid gap-2 text-sm font-semibold">
    {en?"Phone number (8–12 digits)":"رقم الهاتف (٨–١٢ رقمًا)"}
    <input name="phone" className="field" type="tel" dir="ltr" autoComplete="tel" inputMode="numeric" minLength={8} maxLength={12} pattern="[0-9]{8,12}" required
      onInput={event=>{
        const input=event.currentTarget;
        input.value=input.value.replace(/[٠-٩۰-۹]/g,char=>String(char.charCodeAt(0)&15)).replace(/[^0-9]/g,"").slice(0,12);
      }}/>
  </label>;
}

export function TeacherPhoto({en=false}:{en?:boolean}){
  const [url,setUrl]=useState("");
  const [error,setError]=useState(false);
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url);},[url]);
  function clear(invalid=false){
    if(input.current)input.current.value="";
    setError(invalid);
    setUrl("");
  }
  return <div className="col-span-full flex items-center gap-4 rounded-xl border bg-muted/40 p-3">
    <label className="flex min-w-0 cursor-pointer items-center gap-4">
      <input ref={input} name="photo" type="file" accept="image/jpeg,image/png" className="peer sr-only"
        aria-label={en?"Profile photo":"الصورة الشخصية"} onChange={event=>{
          const file=event.currentTarget.files?.[0];
          if(!file)return clear();
          if(!["image/png","image/jpeg"].includes(file.type)||file.size>5242880)return clear(true);
          setError(false);
          setUrl(URL.createObjectURL(file));
        }}/>
      <span className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-primary bg-white text-primary peer-focus-visible:ring-2 sm:size-28">
        {url?<Image src={url} unoptimized width={112} height={112} className="size-full object-cover" alt={en?"Photo preview":"معاينة الصورة"} onError={()=>clear(true)}/>:<Camera size={32} aria-hidden/>}
      </span>
      <span className="grid gap-1 text-sm">
        <strong className="text-base text-primary">{url?(en?"Change photo":"تغيير الصورة"):(en?"Upload profile photo":"رفع الصورة الشخصية")}</strong>
        <span dir="ltr" className="text-muted-foreground">JPG / PNG</span>
        {error&&<span role="alert" className="text-destructive">{en?"Choose a valid image up to 5 MB":"اختر صورة صالحة حتى ٥ ميجابايت"}</span>}
      </span>
    </label>
    {url&&<button className="ms-auto min-h-11 text-sm underline" type="button" onClick={()=>clear()}>{en?"Remove":"حذف"}</button>}
  </div>;
}
