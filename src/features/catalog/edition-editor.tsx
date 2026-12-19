"use client";

import { useActionState, useEffect, useState } from "react";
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

export function EditionEditor({ edition, id, grades, course }: {
  edition?: Edition; id: string; grades: { id: string; name: string }[];
  course?: { grade_id: string; track: string };
}) {
  const [dirty,setDirty]=useState(false);
  const [message, submit, busy] = useActionState(async(previous:string,form:FormData)=>{
    const result=await changeEdition(previous,form);
    if(result==="تم الحفظ.") setDirty(false);
    return result;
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
  return <form action={submit} className="ts-editor grid min-w-0 gap-3 py-3"
    onChange={()=>setDirty(true)}
    onClick={event=>{if(event.target instanceof Element&&event.target.closest('button[type="button"]:not([data-collapse])'))setDirty(true);}}>
    <input type="hidden" name="edition" value={id} />
    <input type="hidden" name="course" value={edition?.course_id ?? ""} />
    <input type="hidden" name="units" value={JSON.stringify(units.map((u,i)=>i?u:{...u,sequential}))} />
    <label><input type="checkbox" checked={sequential} onChange={e=>setSequential(e.target.checked)}/> فتح الدروس بالتتابع بعد إكمال السابق</label>
    <p role="status">{uploading?"جاري رفع الملف…":uploadMessage||"الحد الأقصى لكل مرفق ٥ ميجابايت أو أقل حسب إعدادات الموقع."}</p>
    <fieldset className="grid min-w-0 gap-3" disabled={uploading||busy}>
    <legend className="font-bold">بيانات المقرر</legend>
    <label>غلاف عام اختياري · PNG أو JPEG حتى 750 كيلوبايت<input className="field" type="file" name="cover" accept="image/jpeg,image/png"/></label>
    <label>اسم المقرر<input className="field" name="title" required minLength={3} maxLength={160} value={title} onChange={e => setTitle(e.target.value)} /></label>
    <label>الوصف<textarea className="field min-h-24" name="description" maxLength={3000} value={description} onChange={e => setDescription(e.target.value)} /></label>
    {course ? <>
      <input type="hidden" name="grade" value={grade} /><input type="hidden" name="track" value={track} />
    </> : <>
      <div className="grid gap-3 sm:grid-cols-2">
      <label>الصف<select className="field" name="grade" required value={grade} onChange={e => setGrade(e.target.value)}>
        <option value="">اختر الصف</option>{grades.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select></label>
      <label>المسار<select className="field" name="track" value={track} onChange={e => setTrack(e.target.value)}>
        <option value="arabic">عربي</option><option value="languages">لغات</option>
      </select></label>
      </div>
    </>}
    {units.map((unit, i) => <fieldset className="grid min-w-0 gap-3 rounded-xl border p-3" key={i}>
      <legend>الوحدة {i+1}</legend>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={!i || busy} onClick={() => setUnits(reorder(units,i,-1))}>تقديم الوحدة</button>
        <button type="button" className={button} disabled={i === units.length-1 || busy} onClick={() => setUnits(reorder(units,i,1))}>تأخير الوحدة</button>
      </div>
      {unit.origin===0&&<button type="button" className={button} disabled={busy} onClick={()=>setUnits(units.filter((_,k)=>k!==i))}>حذف الوحدة الجديدة</button>}
      <label>عنوان الوحدة<input className="field" required value={unit.title} onChange={e => edit(i, { title: e.target.value })} /></label>
      {unit.lessons.map((lesson, j) => {
        const update = (patch: Partial<typeof lesson>) => edit(i, { lessons: unit.lessons.map((l,k) => k === j ? { ...l, ...patch } : l) });
        return <div key={j} className="grid gap-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={!j || busy} onClick={() => edit(i,{ lessons: reorder(unit.lessons,j,-1) })}>تقديم الدرس</button>
            <button type="button" className={button} disabled={j === unit.lessons.length-1 || busy} onClick={() => edit(i,{ lessons: reorder(unit.lessons,j,1) })}>تأخير الدرس</button>
          </div>
          {lesson.origin===0&&<button type="button" className={button} disabled={busy} onClick={()=>edit(i,{lessons:unit.lessons.filter((_,k)=>k!==j)})}>حذف الدرس الجديد</button>}
          <label>عنوان الدرس {j+1}<input className="field" required value={lesson.title} onChange={e => update({ title: e.target.value })} /></label>
          <label>محتوى الدرس<textarea className="field min-h-28" required value={lesson.body} onChange={e => update({ body: e.target.value })} /></label>
          <p className="text-sm">ابدأ سطر العنوان بـ ## ثم مسافة، واستخدم **للنص الغامق**.</p>
          <label>تدريب اختياري<textarea className="field" maxLength={3000} value={lesson.exercise??""} onChange={e=>update({exercise:e.target.value})}/></label>
          <LessonMaterial asset={lesson.asset}/>
          <label>فيديو MP4 أو صورة أو PDF<input className="field" type="file" accept="image/png,image/jpeg,application/pdf,video/mp4" onChange={async e=>{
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
        </div>;
      })}
      <button type="button" className={button} onClick={() => edit(i, { lessons: [...unit.lessons, blank()] })}>إضافة درس</button>
    </fieldset>)}
    <button type="button" className={button} onClick={() => setUnits([...units, { origin: 0, title: "", lessons: [blank()] }])}>إضافة وحدة</button>
    <div className="ts-actions">
    <button disabled={busy} className={button} name="action" value="save">حفظ المسودة</button>
    {!!units.length && <details className="rounded-lg border p-3">
      <summary className="cursor-pointer py-2 font-bold">معاينة المحتوى قبل الإرسال</summary>
      {units.map((unit,i) => <section key={i} className="my-3 break-words"><h3 className="font-bold">{unit.title}</h3>
        {unit.lessons.map((lesson,j) => <article key={j} className="py-2"><h4 className="font-semibold">{lesson.title}</h4>
          <p className="whitespace-pre-wrap">{lesson.body}</p></article>)}</section>)}
    </details>}
    <button disabled={busy || !description.trim() || !units.length} className={button} name="action" value="submit">إرسال للمراجعة</button>
    <button type="button" data-collapse disabled={busy||uploading} className={button}
      onClick={event=>{
        const panel=event.currentTarget.closest("details");
        if(panel){panel.open=false;panel.querySelector("summary")?.focus();}
      }}>طي المحرر</button>
    </div>
    </fieldset>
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
