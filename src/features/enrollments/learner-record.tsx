"use client";
import {useActionState,useState} from "react";
import {saveOperation} from "@/features/teachers/operation-actions";

type RecordData={grades:{id:string;name:string}[];current?:{id:string;name:string;grade:string;year:number}[]};

export function LearnerRecord({data,admin=false,year}:{data:RecordData;admin?:boolean;year:number}){
 const [selected,select]=useState("");
 const [bulk,toggle]=useState(false);
 const [grade,setGrade]=useState("");
 const [result,submit,busy]=useActionState(saveOperation,"");
 const current=admin?data.current?.find(x=>x.id===selected):data.current?.[0];
 if(!data.grades?.length||admin&&!data.current?.length)return null;
 const target=data.grades.find(g=>g.id===grade);
 const old=data.grades.find(g=>g.id===current?.grade);
 return <details className="soft-card p-4">
   <summary className="cursor-pointer py-2 font-bold">{admin?"الترحيل السنوي للطلاب":"طلب تعديل الاسم والصف"}</summary>
   <form action={submit} className="grid gap-2">
    <input type="hidden" name="academic" value={admin?bulk?"cohort":"rollover":"profile"}/>
    {admin?<label>الطالب صاحب الملف المعتمد<select name="id" value={selected} onChange={e=>{select(e.target.value);setGrade("");}} required className="field">
     <option value="">اختيار الطالب</option>
     {data.current?.map(r=><option key={r.id} value={r.id}>{r.name} · {r.year} · {r.id.slice(0,8)}</option>)}
    </select></label>:<>
      <label>اسم العرض<input className="field" name="name" required minLength={2} maxLength={80} defaultValue={current?.name}/></label>
      <label>الاسم الرسمي<input className="field" name="official" required minLength={3} maxLength={120}/></label>
      <label>تاريخ الميلاد<input type="date" className="field" name="birth" required/></label>
      <label>المسار<select className="field" name="track" required><option value="">اختر</option><option value="arabic">عربي</option><option value="languages">لغات</option></select></label>
      <label>الصورة الشخصية<input type="file" name="photo" accept="image/png,image/jpeg,image/webp"/></label>
      <p>تتحدد المرحلة من الصف المختار. اترك بيانات التواصل فارغة للاحتفاظ بها. التغيير يتطلب موافقة ثم تحققًا.</p>
      <label>البريد الجديد<input type="email" name="email" className="field"/></label>
      <label>الهاتف الدولي الجديد<input type="tel" name="phone" dir="ltr" placeholder="+20" className="field"/></label>
      <label>سبب الطلب<textarea name="body" required maxLength={300} className="field"/></label>
    </>}
    {current&&<p>{current.name} · {old?.name} · {current.year}</p>}
    <label>الصف المطلوب<select className="field" required name="grade" value={grade} onChange={e=>setGrade(e.target.value)}>
     <option value="">اختر الصف</option>{data.grades.map(g=><option value={g.id} key={g.id}>{g.name}</option>)}
    </select></label>
    {admin&&current&&target&&<label><input type="checkbox" checked={bulk} onChange={e=>toggle(e.target.checked)}/> ترحيل طلاب من نفس الصف والسنة معًا</label>}
    {admin?current&&target&&<div key={current.id+grade+bulk}>
      {bulk&&<fieldset><legend>راجع الملفات المحددة قبل التنفيذ</legend>
        {data.current?.filter(r=>r.grade===current.grade&&r.year===current.year).map(r=><label className="block py-2" key={r.id}>
          <input type="checkbox" name="members" value={r.id} defaultChecked={r.id===current.id} required={r.id===current.id}/> {r.name} · {r.id.slice(0,8)}
        </label>)}
      </fieldset>}
      <input type="hidden" name="year" value={current.year+1}/>
      <p>{bulk?"الملفات المحددة":"ملف طالب واحد"} · {target.name} · {current.year+1}. تظل الاشتراكات والنتائج والمدفوعات كما هي.</p>
      <label><input type="checkbox" required/> راجعت الصف والسنة وأوافق على التنفيذ</label>
    </div>:<label>سنة بداية العام الدراسي<select name="year" className="field">
      {current?<option value={year}>{current.year}</option>:<><option>{year}</option><option>{year-1}</option></>}
    </select></label>}
    <button className="min-h-11 underline" disabled={busy||!target||admin&&!current}>{admin?"تنفيذ الترحيل":"إرسال للمراجعة"}</button>
    <p role="status">{result==="saved"?"تم الحفظ":result==="failed"?"تعذر الحفظ. راجع البيانات والطلبات المفتوحة.":""}</p>
   </form>
 </details>;
}
