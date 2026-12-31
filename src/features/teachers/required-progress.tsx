"use client";
import {useEffect,useRef,useState} from "react";

export function RequiredProgress({en=false,profile=false}:{en?:boolean;profile?:boolean}){
  const progress=useRef<HTMLDivElement>(null);
  const [incomplete,setIncomplete]=useState<{name:string;label:string}[]>([]);
  const [completion,setCompletion]=useState(0);
  useEffect(()=>{
    const form=progress.current?.closest("form");
    if(!form)return;
    const measure=()=>{
      const fields=Array.from(form.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>("input[required],textarea[required],select[required]"));
      const valid=fields.filter(f=>!f.disabled&&f.validity.valid&&!!f.value.trim()&&
        (f.type!=="checkbox"||(f as HTMLInputElement).checked)&&
        (!("minLength" in f)||f.value.trim().length>=f.minLength));
      const grades=form.querySelectorAll("input[name=grades]:checked").length;
      const list=fields.filter(f=>!valid.includes(f)).map(f=>({name:f.name,label:f.labels?.[0]?.firstChild?.textContent?.trim()||f.name}));
      if(!profile&&(!grades||grades>20))list.push({name:"grades",label:en?"Grades":"الصفوف"});
      setIncomplete(list);
      setCompletion(Math.round(100*(valid.length+Number(!profile&&grades>0&&grades<=20))/Math.max(1,fields.length+Number(!profile))));
    };
    const schedule=()=>requestAnimationFrame(measure);
    measure();
    form.addEventListener("input",schedule);
    form.addEventListener("change",schedule);
    form.addEventListener("reset",schedule);
    return ()=>{form.removeEventListener("reset",schedule);form.removeEventListener("input",schedule);form.removeEventListener("change",schedule)};
  },[en,profile]);
  return <div ref={progress} className="col-span-full grid gap-2 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-950">
          <span>{en?"Required fields":"استكمال حقول الطلب المطلوبة"} · {completion}%</span>
          <progress className="h-2 w-full accent-emerald-700" aria-label={en?"Required fields":"استكمال الحقول"} max={100} value={completion}/>
          {incomplete.length>0&&<details open><summary>{en?"Missing information and documents":"البيانات والمستندات الناقصة"}</summary>
           <div className="flex flex-wrap gap-2">{incomplete.map((item,i)=><button type="button" key={item.name+i} className="min-h-9 rounded-lg border bg-white px-2 underline" onClick={e=>{
             const form=e.currentTarget.form;
             const input=form?.elements.namedItem(item.name);
             const element=input instanceof RadioNodeList?input.item(0):input;
             const target=element instanceof HTMLElement&&!element.matches(":disabled")?element:form?.querySelector<HTMLElement>(item.name==="grades"?"[name=subject]":"select:required:invalid");
             target?.scrollIntoView({block:"center"});target?.focus();
           }}>{item.label}</button>)}</div>
          </details>}
          <p className="font-normal">{profile?"يظل الملف المنشور كما هو حتى اعتماد الطلب.":en?"Save a draft below to resume later.":"يمكن حفظ مسودة أسفل النموذج. تظل المستندات والتفعيل مرحلتين منفصلتين بعد القبول المبدئي."}</p>
        </div>;
}
