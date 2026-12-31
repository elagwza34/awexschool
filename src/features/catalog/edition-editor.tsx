"use client";

import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import { useActionState, useEffect, useRef, useState } from "react";
import { changeEdition } from "./edition-actions";
import { LessonMaterial } from "./lesson-material";

function reorder<T>(items: T[], index: number, direction: number) {
  const copy = [...items];
  const [item] = copy.splice(index, 1);
  copy.splice(index + direction, 0, item);
  return copy;
}

export type Unit = { origin?: number; title: string; lessons: { origin?: number; title: string; body: string;asset?:string;exercise?:string }[] };
export type Edition = {
  cover_path?: string|null; id: string; course_id: string; title: string; description: string; units: Unit[];
  sequential?:boolean;
  revision: number; state: "draft" | "review" | "rejected" | "approved" | "published"; reason: string | null;
};

const button = "min-h-11 rounded-xl border px-4 font-semibold text-primary";
const blank = () => ({ origin: 0, title: "", body: "" });
const steps = ["بيانات المقرر", "الوحدات والدروس", "المعاينة والإرسال"];
const primary = button + " ts-action";

export function EditionEditor({ edition, id, grades, course }: {
  edition?: Edition; id: string; grades: { id: string; name: string }[];
  course?: { grade_id: string; track: string };
}) {
  const [dirty,setDirty]=useState(false);
  const [step,setStep]=useState(0);
  const [issue,setIssue]=useState("");
  const heading=useRef<HTMLHeadingElement>(null);
  const cover=useRef<HTMLInputElement>(null);
  const [coverName,setCoverName]=useState("");
  function move(to:number, warning="") {
    setIssue(warning);
    setStep(to);
    requestAnimationFrame(()=>{
      heading.current?.focus({preventScroll:true});
      heading.current?.scrollIntoView({block:"start"});
    });
  }
  const [editionId] = useState(id);
  const [courseId, setCourseId] = useState(edition?.course_id ?? "");
  const [message, submit, busy] = useActionState(async(_:string,form:FormData)=>{
    try {
      const response=await fetch("/api/course-edition",{method:"POST",body:form,redirect:"error"});
      if (response.status===413) return "حجم الطلب كبير. قلّل حجم الغلاف أو المحتوى ثم أعد المحاولة.";
      const saved=await response.json();
      if(!response.ok) return String(saved.message || "تعذّر الحفظ. أعد المحاولة.");
      if(!saved.course || saved.message!=="تم الحفظ.") throw new Error();
      setCourseId(saved.course);
      const result=saved.message as string;
      setDirty(false);
      if(cover.current) cover.current.value="";
      setCoverName("");
      return form.get("action")==="submit" ? "تم إرسال المقرر للمراجعة." : result;
    } catch {
      return "انقطع الاتصال قبل تأكيد الحفظ. احتفظ بالصفحة مفتوحة وأعد المحاولة.";
    }
  }, "");
  useEffect(()=>{
    if(!dirty) return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue=true;};
    const confirmLeave=(event:MouseEvent)=>{
      if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!(event.target instanceof Element))return;
      const link=event.target.closest("a[href]");
      if(!(link instanceof HTMLAnchorElement)||link.target==="_blank"||link.hasAttribute("download")||link.href.split("#")[0]===location.href.split("#")[0])return;
      if(!window.confirm("لديك تعديلات غير محفوظة في المقرر. مغادرة الصفحة؟")){
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload",warn);
    document.addEventListener("click",confirmLeave,true);
    return ()=>{
      window.removeEventListener("beforeunload",warn);
      document.removeEventListener("click",confirmLeave,true);
    };
  },[dirty]);
  const [uploading,setUploading]=useState(false);
  const [uploadMessage,setUploadMessage]=useState("");
  const [sequential,setSequential]=useState(edition?.sequential??false);
  const [units, setUnits] = useState<Unit[]>(() => (edition?.units ?? []).map((unit,i) => ({
    ...unit, origin: edition?.state === "published" ? i+1 : unit.origin ?? i+1,
    lessons: unit.lessons.map((lesson,j) => ({
      ...lesson, origin: edition?.state === "published" ? j+1 : lesson.origin ?? j+1,
    })),
  })));
  const [title, setTitle] = useState(edition?.title ?? "");
  const [description, setDescription] = useState(edition?.description ?? "");
  const [grade, setGrade] = useState(course?.grade_id ?? (grades.length===1?grades[0].id:""));
  const [track, setTrack] = useState(course?.track ?? "arabic");
  function edit(index: number, update: Partial<Unit>) {
    setUnits(units.map((unit, i) => i === index ? { ...unit, ...update } : unit));
  }
  const gradeName=grades.find(item=>item.id===grade)?.name ?? grade;
  const lessonCount=units.reduce((count,unit)=>count+unit.lessons.length,0);
  function validate(content:boolean, draft=false) {
    if(title.trim().length<3) return move(0,"اكتب اسم المقرر في ٣ أحرف على الأقل.");
    if(!grade) return move(0,"اختر الصف الدراسي.");
    if(!draft && !description.trim()) return move(0,"اكتب وصفًا قصيرًا قبل متابعة إنشاء المقرر، أو احفظه كمسودة.");
    const file=cover.current?.files?.[0];
    if(file && (file.size>750000 || !["image/png","image/jpeg"].includes(file.type)))
      return move(0,"اختر غلاف PNG أو JPEG بحجم لا يتجاوز ٧٥٠ كيلوبايت.");
    if(!content) return true;
    if(!units.length && (!draft || file)) return move(1,"أضف وحدة ودرسًا على الأقل قبل إرسال المقرر أو حفظ الغلاف.");
    for(const [i,unit] of units.entries()){
      if(!unit.title.trim()) return move(1,"اكتب عنوان الوحدة "+(i+1)+".");
      if(!unit.lessons.length) return move(1,"أضف درسًا إلى الوحدة "+(i+1)+".");
      const missing=unit.lessons.findIndex(lesson=>!lesson.title.trim()||!lesson.body.trim());
      if(missing!==-1) return move(1,"أكمل عنوان ومحتوى الدرس "+(missing+1)+" في الوحدة "+(i+1)+".");
    }
    return true;
  }
  if(message==="تم إرسال المقرر للمراجعة.") return <p role="status" className="py-4 font-bold text-primary">{message}</p>;
  return <form action={submit} noValidate className="ts-editor grid min-w-0 gap-4 py-3"
    onReset={event=>event.preventDefault()}
    onKeyDown={event=>{if(event.key==="Enter"&&event.target instanceof HTMLInputElement&&event.target.type==="text")event.preventDefault();}}
    onSubmit={event=>{
      const action=(event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
      if(busy || uploading || (action!=="save" && (action!=="submit" || step!==2)) || !validate(true,action==="save")) event.preventDefault();
    }}
    onChange={()=>{setDirty(true);setIssue("");}}
    onClick={event=>{if(event.target instanceof Element&&event.target.closest('[data-content] button[type="button"]'))setDirty(true);}}>
    <input type="hidden" name="edition" value={editionId} />
    <input type="hidden" name="course" value={courseId} />
    <input type="hidden" name="units" value={JSON.stringify(units.map((u,i)=>i?u:{...u,sequential}))} />
    <ScrollableTabs as="ol" aria-label="خطوات إعداد المقرر" className="gap-2">
      {steps.map((label,index)=><li key={label} aria-current={step===index?"step":undefined}
        className={`flex flex-col items-center gap-2 rounded-xl border p-2 text-center text-xs font-bold sm:flex-row sm:p-3 sm:text-sm ${step===index?"border-primary bg-secondary text-primary":"border-border text-muted-foreground"}`}>
        <span className={`grid size-7 shrink-0 place-items-center rounded-full ${index<=step?"bg-primary text-white":"bg-secondary"}`}>{index+1}</span>
        {label}
      </li>)}
    </ScrollableTabs>
    <h3 ref={heading} tabIndex={-1} className="scroll-mt-40 text-lg font-bold outline-none">{steps[step]}</h3>
    {issue&&<p role="alert" className="font-semibold text-destructive">{issue}</p>}
    <fieldset disabled={uploading||busy} className="grid min-w-0 gap-4">
    <div hidden={step!==0}>
      <div className="grid min-w-0 gap-4">
        <p className="text-sm text-muted-foreground">اختر الصف ولغة الدراسة، ثم اكتب ما سيتعلمه الطالب. يمكنك حفظ مسودة بالاسم والصف فقط.</p>
        <label>اسم المقرر<input className="field" placeholder="مثال: أساسيات الرياضيات للصف الرابع" name="title" required minLength={3} maxLength={160} value={title} onChange={e => setTitle(e.target.value)} /></label>
        {course || courseId ? <>
          <p>{gradeName} · {track==="arabic"?"عربي":"لغات"}</p>
          <input type="hidden" name="grade" value={grade} /><input type="hidden" name="track" value={track} />
        </> : <>
      <div className="grid gap-3 sm:grid-cols-2">
      <label>الصف<select className="field" name="grade" required value={grade} onChange={e => setGrade(e.target.value)}>
        <option value="">اختر الصف</option>{grades.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select></label>
      <label>لغة الدراسة<select className="field" name="track" value={track} onChange={e => setTrack(e.target.value)}>
        <option value="arabic">عربي</option><option value="languages">لغات</option>
      </select></label>
      </div>
        </>}
        <label>وصف المقرر<textarea className="field min-h-24" placeholder="مثال: يتعلم الطالب جمع الأعداد وطرحها من خلال مسائل من الحياة اليومية." name="description" maxLength={3000} value={description} onChange={e => setDescription(e.target.value)} /></label>
        <label>غلاف المقرر (اختياري) · PNG أو JPEG حتى ٧٥٠ كيلوبايت
          <input className="field" ref={cover} type="file" name="cover" accept="image/jpeg,image/png" onChange={e=>setCoverName(e.target.files?.[0]?.name??"")}/>
        </label>
      </div>
    </div>
    <div hidden={step!==1} data-content>
      <div className="grid min-w-0 gap-4">
        <p className="text-sm text-muted-foreground">الوحدة بتجمع دروس مرتبطة ببعض. مثلًا، في وحدة «الأعداد» أضف درس «الجمع» ثم درس «الطرح».</p>
        {units.length>0&&<label><input type="checkbox" checked={sequential} onChange={e=>setSequential(e.target.checked)}/> فتح الدروس بالتتابع بعد إكمال الدرس السابق</label>}
    {units.map((unit, i) => <fieldset className="grid min-w-0 gap-3 rounded-xl border p-3" key={i}>
      <legend>الوحدة {i+1}</legend>
      {units.length>1&&<div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={!i || busy} onClick={() => setUnits(reorder(units,i,-1))}>تقديم الوحدة</button>
        <button type="button" className={button} disabled={i === units.length-1 || busy} onClick={() => setUnits(reorder(units,i,1))}>تأخير الوحدة</button>
      </div>}
      <label>عنوان الوحدة<input className="field" required value={unit.title} onChange={e => edit(i, { title: e.target.value })} /></label>
      {unit.origin===0&&<button type="button" className={button} disabled={busy} onClick={()=>setUnits(units.filter((_,k)=>k!==i))}>حذف الوحدة الجديدة</button>}
      {unit.lessons.map((lesson, j) => {
        const update = (patch: Partial<typeof lesson>) => edit(i, { lessons: unit.lessons.map((l,k) => k === j ? { ...l, ...patch } : l) });
        return <div key={j} className="grid min-w-0 gap-2 border-t pt-3">
          {unit.lessons.length>1&&<div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={!j || busy} onClick={() => edit(i,{ lessons: reorder(unit.lessons,j,-1) })}>تقديم الدرس</button>
            <button type="button" className={button} disabled={j === unit.lessons.length-1 || busy} onClick={() => edit(i,{ lessons: reorder(unit.lessons,j,1) })}>تأخير الدرس</button>
          </div>}
          <label>عنوان الدرس {j+1}<input className="field" required value={lesson.title} onChange={e => update({ title: e.target.value })} /></label>
          <label>محتوى الدرس<textarea className="field min-h-28" required value={lesson.body} onChange={e => update({ body: e.target.value })} /></label>
          <p className="text-sm">ابدأ سطر العنوان بـ ## ثم مسافة، واستخدم **للنص الغامق**.</p>
          <label>تدريب اختياري<textarea className="field" maxLength={3000} value={lesson.exercise??""} onChange={e=>update({exercise:e.target.value})}/></label>
          <LessonMaterial asset={lesson.asset}/>
          <label>مرفق اختياري · فيديو MP4 أو صورة أو PDF حتى ٥ ميجابايت حسب إعدادات الموقع<input className="field" type="file" accept="image/png,image/jpeg,application/pdf,video/mp4" onChange={async e=>{
            const file=e.target.files?.[0];
            e.target.value="";
            if(!file) return;
            setUploading(true);
            try{
              const response=await fetch("/api/lesson-material",{method:"POST",body:file});
              if(!response.ok) throw new Error();
              const {key}=await response.json();
              update({asset:key});
              setUploadMessage("رُفع الملف. احفظ النسخة لتثبيت التغيير.");
            }catch{setUploadMessage("تعذر رفع الملف. تحقق من الصيغة والحجم والاتصال.");}
            finally{setUploading(false);}
          }}/></label>
          {lesson.asset&&<button type="button" className={button} onClick={()=>update({asset:undefined})}>فصل الملف عن النسخة</button>}
          {lesson.origin===0&&<button type="button" className={button} disabled={busy} onClick={()=>edit(i,{lessons:unit.lessons.filter((_,k)=>k!==j)})}>حذف الدرس الجديد</button>}
        </div>;
      })}
      <button type="button" className={button} onClick={() => edit(i, { lessons: [...unit.lessons, blank()] })}>إضافة درس</button>
    </fieldset>)}
        <button type="button" className={units.length?button:primary} onClick={()=>setUnits([...units,{origin:0,title:"",lessons:[blank()]}])}>{units.length?"إضافة وحدة أخرى":"إضافة أول وحدة"}</button>
        <p role="status" className="text-sm">{uploading?"جارٍ رفع الملف…":uploadMessage}</p>
      </div>
    </div>
    {step===2&&<section className="grid min-w-0 gap-3 break-words">
      <div className="rounded-xl bg-secondary p-4">
        <h4 className="text-lg font-bold">{title}</h4>
        <p className="my-2 text-sm">{gradeName} · {track==="arabic"?"عربي":"لغات"} · عدد الوحدات {units.length} · عدد الدروس {lessonCount}</p>
        <p className="whitespace-pre-wrap">{description}</p>
        {coverName&&<p>الغلاف المختار · {coverName}</p>}
        <p className="mt-2 text-sm">{sequential?"تُفتح الدروس بالترتيب":"يمكن للطالب اختيار أي درس"}</p>
      </div>
      {units.map((unit,i)=><section key={i} className="rounded-xl border p-4">
        <h4 className="font-bold">الوحدة {i+1} · {unit.title}</h4>
        {unit.lessons.map((lesson,j)=><article key={j} className="mt-3 border-t pt-3">
          <h5 className="font-semibold">الدرس {j+1} · {lesson.title}</h5>
          <p className="whitespace-pre-wrap">{lesson.body}</p>
          {lesson.exercise&&<p className="mt-2 whitespace-pre-wrap">تدريب · {lesson.exercise}</p>}
          <LessonMaterial asset={lesson.asset}/>
        </article>)}
      </section>)}
      <p>بعد الإرسال، تراجع الإدارة المقرر قبل نشره. لو حابب تكمل لاحقًا، احفظه كمسودة.</p>
    </section>}
    <div className="ts-actions border-t pt-4">
      {step>0&&<button type="button" className={button} onClick={()=>move(step-1)}>السابق</button>}
      {step<2?<button key="next" type="button" className={primary} onClick={()=>{if(validate(step===1))move(step+1);}}>
        {step===0?"التالي · الوحدات والدروس":"التالي · معاينة المقرر"}
      </button>:<button key="send" type="submit" className={button} name="action" value="submit">إرسال للمراجعة</button>}
      <button type="submit" className={button} name="action" value="save">حفظ المسودة</button>
    <button type="button" data-collapse disabled={busy||uploading} className={button}
      onClick={event=>{
        const panel=event.currentTarget.closest("details");
        if(panel){panel.open=false;panel.querySelector("summary")?.focus();}
      }}>طي المحرر</button>
    </div>
    </fieldset>
    {busy&&<p role="status">جارٍ الحفظ…</p>}
    {!busy && message && message!=="تم الحفظ." && <button type="button" className={button} onClick={()=>{
      const text=[title,description,...units.flatMap(unit=>[unit.title,...unit.lessons.flatMap(l=>[l.title,l.body,l.exercise??""])])].join("\n\n");
      const link=document.createElement("a");
      link.href=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
      link.download="course-notes.txt";
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }}>تنزيل نسخة من النصوص قبل المغادرة</button>}
    {message&&<p role={message==="تم الحفظ."?"status":"alert"}>{message}</p>}
  </form>;
}

export function ReviewEdition({ edition }: { edition: Edition }) {
  const [message, submit, busy] = useActionState(changeEdition, "");
  return <form action={submit} className="grid gap-3">
    <input type="hidden" name="edition" value={edition.id} />
    {edition.state === "approved" ? <>
      <button className={button} disabled={busy} name="action" value="publish">نشر المحتوى للمشتركين</button>
    </> : <>
      <label>سبب القرار<textarea className="field min-h-24" name="reason" required /></label>
      <button className={button} disabled={busy} name="action" value="approve">اعتماد المحتوى</button>
      <button className={button} disabled={busy} name="action" value="reject">إعادة للتعديل</button>
    </>}
    <p role="status">{message}</p>
  </form>;
}
