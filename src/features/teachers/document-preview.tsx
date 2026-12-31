"use client";

import {useEffect,useRef,useState} from "react";
import {Dialog,DialogContent,DialogTitle,DialogTrigger} from "@/shared/components/ui/dialog";
import {materialExtension} from "@/features/catalog/material-format";

export function DocumentPreview({source,label}:{source:string|File;label:string}) {
 return <Dialog>
  <DialogTrigger asChild><button type="button" className="min-h-10 font-semibold text-primary underline">معاينة الملف</button></DialogTrigger>
  <DialogContent dir="rtl" aria-describedby={undefined} className="grid h-[90dvh] w-[96vw] max-w-none grid-rows-[auto_auto_1fr] gap-2 p-3 sm:max-w-5xl">
   <DialogTitle className="px-8 text-base break-all">{label}</DialogTitle>
   <Viewer source={source}/>
  </DialogContent>
 </Dialog>;
}

// Render pixels only. No viewer iframe, document scripts, links or external URLs.
function Viewer({source}:{source:string|File}){
 const area=useRef<HTMLDivElement>(null);
 const [page,setPage]=useState(1),[total,setTotal]=useState(1);
 const [zoom,scale]=useState(1),[rotation,rotate]=useState(0);
 const [status,message]=useState("جارٍ فتح المستند…");
 const [content,setContent]=useState<Blob>();
 useEffect(()=>{
  const controller=new AbortController();
  async function load(){
   if(typeof source!=="string")return source;
   const res=await fetch(source,{cache:"no-store",redirect:"error",signal:controller.signal});
   if(!res.ok)throw Error();
   return res.blob();
  }
  load().then(setContent).catch(()=>message("تعذّر فتح الملف. تحقّق من صلاحية الوصول."));
  return ()=>controller.abort();
 },[source]);
 useEffect(()=>{
  const root=area.current;
  if(!root||!content)return;
  let stopped=false,dispose=()=>{};
  const canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d")!;
  const fit=(w:number,h:number)=>{
   const ratio=Math.min((root.clientWidth-16)/w,(root.clientHeight-16)/h)*zoom;
   const density=Math.min(2,4096/Math.max(w,h)/ratio);
   canvas.style.width=w*ratio+"px";canvas.style.height=h*ratio+"px";
   canvas.width=Math.ceil(w*ratio*density);canvas.height=Math.ceil(h*ratio*density);
   canvas.className="mx-auto max-w-none bg-white shadow";
   return ratio*density;
  };
  async function draw(){
   const bytes=new Uint8Array(await content!.arrayBuffer());
   const ext=["application/pdf","image/jpeg","image/png"].map(t=>materialExtension(t,bytes)).find(Boolean);
   if(!ext)throw Error();
   if(ext==="pdf"){
    const pdf=await import("pdfjs-dist");
    if(stopped)return;
    pdf.GlobalWorkerOptions.workerSrc=new URL("pdfjs-dist/build/pdf.worker.min.mjs",import.meta.url).toString();
    const job=pdf.getDocument({data:bytes,useWorkerFetch:false,useWasm:false,maxImageSize:25000000,disableFontFace:true});
    dispose=()=>{void job.destroy()};
    const doc=await job.promise;
    if(stopped)return;
    setTotal(doc.numPages);
    const sheet=await doc.getPage(page);
    if(stopped)return;
    const angle=(sheet.rotate+rotation)%360;
    const view=sheet.getViewport({scale:1,rotation:angle});
    const viewport=sheet.getViewport({scale:fit(view.width,view.height),rotation:angle});
    await sheet.render({canvas,viewport,annotationMode:pdf.AnnotationMode.DISABLE}).promise;
   }else{
    const bitmap=await createImageBitmap(content!);
    const {width:w,height:h}=bitmap;
    const factor=rotation%180?fit(h,w):fit(w,h);
    ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(rotation*Math.PI/180);
    ctx.scale(factor,factor);ctx.drawImage(bitmap,-w/2,-h/2);bitmap.close();
   }
   if(!stopped){root!.replaceChildren(canvas);message("")}
  }
  void draw().catch(()=>{if(!stopped)message("تعذّرت المعاينة. الملف غير مدعوم أو تالف أو محمي.")});
  return ()=>{stopped=true;dispose();canvas.remove()};
 },[content,page,rotation,zoom]);
 return <>
  <div className="flex flex-wrap items-center gap-1 text-xs [&_button]:min-h-10 [&_button]:rounded-lg [&_button]:border [&_button]:px-3">
   <button type="button" onClick={()=>scale(Math.min(5,zoom+.25))}>تكبير</button>
   <button type="button" onClick={()=>scale(Math.max(.25,zoom-.25))}>تصغير</button>
   <button type="button" onClick={()=>{scale(1);rotate(0);if(zoom===1&&!rotation&&content)setContent(content.slice())}}>ملاءمة الشاشة</button>
   <button type="button" onClick={()=>rotate((rotation+90)%360)}>تدوير</button>
   {typeof document!=="undefined"&&document.fullscreenEnabled&&<button type="button" onClick={e=>void (document.fullscreenElement?document.exitFullscreen():e.currentTarget.closest<HTMLElement>('[role="dialog"]')?.requestFullscreen())?.catch(()=>{})}>ملء الشاشة</button>}
   {total>1&&<><button type="button" disabled={page===1} onClick={()=>setPage(page-1)}>الصفحة السابقة</button>
   <span>{page} من {total}</span><button type="button" disabled={page===total} onClick={()=>setPage(page+1)}>الصفحة التالية</button></>}
   <span role="status">{status}</span>
  </div>
  <div ref={area} className="min-h-0 min-w-0 overflow-auto rounded-lg bg-slate-200 p-1" dir="ltr"/>
 </>;
}
