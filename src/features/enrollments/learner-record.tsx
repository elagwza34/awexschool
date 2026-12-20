"use client";
import {useActionState,useState} from "react";
import {saveOperation} from "@/features/teachers/operation-actions";

type RecordData={grades:{id:string;name:string}[];current?:{id:string;name:string;grade:string;year:number}[]};

export function LearnerRecord({data,admin=false,year}:{data:RecordData;admin?:boolean;year:number}){
 const [selected,select]=useState("");
 const [grade,setGrade]=useState("");
 const [result,submit,busy]=useActionState(saveOperation,"");
 const current=admin?data.current?.find(x=>x.id===selected):data.current?.[0];
 if(!data.grades?.length||admin&&!data.current?.length)return null;
 const target=data.grades.find(g=>g.id===grade);
 const old=data.grades.find(g=>g.id===current?.grade);
 return <details className="soft-card p-4">
   <summary className="cursor-pointer py-2 font-bold">{admin?"الترحيل السنوي للطلاب":"طلب تعديل الاسم والصف"}</summary>
   <form action={submit} className="grid gap-2">
    <input type="hidden" name="academic" value={admin?"rollover":"profile"}/>
    {admin?<label>الطالب صاحب الملف المعتمد<select name="id" value={selected} onChange={e=>{select(e.target.value);setGrade("");}} required className="field">
     <option value="">اختيار الطالب</option>
     {data.current?.map(r=><option key={r.id} value={r.id}>{r.name} · {r.year} · {r.id.slice(0,8)}</option>)}
    </select></label>:<>
      <label>اسم العرض<input className="field" name="name" required minLength={2} maxLength={80} defaultValue={current?.name}/></label>
      <label>سبب الطلب<textarea name="body" required maxLength={300} className="field"/></label>
    </>}
    {current&&<p>{current.name} · {old?.name} · {current.year}</p>}
    <label>الصف المطلوب<select className="field" required name="grade" value={grade} onChange={e=>setGrade(e.target.value)}>
     <option value="">اختر الصف</option>{data.grades.map(g=><option value={g.id} key={g.id}>{g.name}</option>)}
    </select></label>
    {admin?current&&target&&<div key={current.id+grade}>
      <input type="hidden" name="year" value={current.year+1}/>
      <p>ملف طالب واحد · {target.name} · {current.year+1}. تظل الاشتراكات والنتائج والمدفوعات كما هي.</p>
      <label><input type="checkbox" required/> راجعت الصف والسنة وأوافق على التنفيذ</label>
    </div>:<label>سنة بداية العام الدراسي<select name="year" className="field">
      {current?<option value={year}>{current.year}</option>:<><option>{year}</option><option>{year-1}</option></>}
    </select></label>}
    <button className="min-h-11 underline" disabled={busy||!target||admin&&!current}>{admin?"تنفيذ الترحيل":"إرسال للمراجعة"}</button>
    <p role="status">{result==="saved"?"تم الحفظ":result==="failed"?"تعذر الحفظ. راجع البيانات والطلبات المفتوحة.":""}</p>
   </form>
 </details>;
}
