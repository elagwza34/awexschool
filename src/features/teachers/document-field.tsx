"use client";
import {useRef,useState} from "react";
import {useFormStatus} from "react-dom";
import {DocumentPreview} from "./document-preview";

export function DocumentField({name,label,required=false,en=false,limit=5242880}:{name:string;label:string;required?:boolean;en?:boolean;limit?:number}){
 const input=useRef<HTMLInputElement>(null);
 const [file,select]=useState<File>();
 const {pending}=useFormStatus();
 const types=name==="cv"?"application/pdf":name==="photo"?"image/jpeg,image/png":"image/jpeg,image/png,application/pdf";
 return <div className="grid min-w-0 content-start gap-2 rounded-xl border bg-white p-3 text-sm">
  <label className="grid min-w-0 gap-1 font-semibold">{label} · {en?(required?"Required":"Optional"):(required?"مطلوب":"اختياري")}
   <span className="text-xs font-normal text-slate-600">{types.replaceAll("image/","").replace("application/","").toUpperCase()} · {limit/1048576} MB {en?"total":"إجمالي الإرسال"}</span>
   <input ref={input} className="field min-w-0 max-w-full" type="file" required={required} name={name} accept={types}
    onChange={e=>{const f=e.target.files?.[0];select(f);e.target.setCustomValidity(f&&(f.size>limit||!f.size||!types.split(",").includes(f.type))?"راجع نوع الملف وحجمه":"")}}/>
  </label>
  {file&&<div className="min-w-0 break-all">
   <bdi>{file.name} · {file.type} · {Math.ceil(file.size/1024)} KB</bdi>
   {file.size>limit||!file.size||!types.split(",").includes(file.type)?<p role="alert">راجع نوع الملف وحجمه</p>:<>
    <p role="status">{pending?<progress aria-label="جارٍ الرفع"/>:"جاهز للإرسال"}</p>
    <DocumentPreview source={file} label={file.name}/></>}
   <button type="button" className="mx-3 underline" onClick={()=>input.current?.click()}>استبدال</button>
   <button type="button" className="underline" onClick={()=>{if(input.current){input.current.value="";input.current.setCustomValidity("");input.current.dispatchEvent(new Event("input",{bubbles:true}))}select(undefined)}}>إزالة</button>
  </div>}
 </div>;
}
