"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";

export type ReportScopes = {
  people: {id:string; name:string; eligible:boolean}[];
  courses: {id:string; title:string}[];
  grants: {actor:string; course:string}[];
};

export function ReportPermissions({initial}:{initial:ReportScopes}) {
  const [data,setData]=useState(initial);
  const [actor,setActor]=useState("");
  const [course,setCourse]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [stale,setStale]=useState(false);
  const person=data.people.find(p=>p.id===actor);
  const subject=data.courses.find(c=>c.id===course);
  const granted=data.grants.some(g=>g.actor===actor&&g.course===course);
  async function change(form:HTMLFormElement) {
    if(busy||stale||!person||!subject||(!granted&&!person.eligible))return;
    const reason=String(new FormData(form).get("reason")??"").trim();
    if(reason.length<3){setMessage("اكتب سببًا واضحًا للتغيير.");return;}
    setBusy(true);
    setMessage("");
    try {
      const client=createClient();
      const result=await client.rpc("finance_delegate",{
        p_actor:actor,p_course:course,p_permission:"report",p_grant:!granted,p_reason:reason,
      });
      const after=await client.rpc("finance_report_scopes");
      if(after.error||!Array.isArray(after.data?.grants))throw Error();
      const updated:ReportScopes=after.data;
      setData(updated);
      const now=updated.grants.some(g=>g.actor===actor&&g.course===course);
      if(result.error||!result.data||now===granted){
        setMessage("لم يُسجّل تغيير جديد. راجع الحالة الحالية والصلاحيات.");
      }else{
        setMessage(granted?"تم سحب تفويض التقارير.":"تم منح تفويض التقارير للمقرر المحدد.");
      }
    } catch {
      setStale(true);
      setMessage("تعذّر تأكيد الحالة. حدّث الصفحة قبل أي تغيير آخر.");
    } finally {setBusy(false);}
  }
  return <section className="soft-card space-y-3 p-4">
    <h2 className="text-lg font-bold">تفويض التقارير المالية</h2>
    <p>تفويض قراءة لمقرر واحد. يتطلب تسليم مستندات ولي الأمر مسؤول إدارة مفوضًا وتحققًا مستقلًا من الهوية. لا يشمل التفويض الصرف أو الاسترداد.</p>
    <fieldset disabled={busy||stale} className="grid min-w-0 gap-3 md:grid-cols-2">
      <label>الموظف
        <select aria-label="الموظف" className="field" value={actor} onChange={e=>{setActor(e.target.value);setCourse("");setMessage("");}}>
          <option value="">اختر الموظف</option>
          {data.people.filter(p=>p.eligible||data.grants.some(g=>g.actor===p.id)).map(p=>
            <option key={p.id} value={p.id}>{p.name} · {p.id.slice(0,8)}{p.eligible?"":" · سحب فقط"}</option>)}
        </select>
      </label>
      <label>المقرر
        <select aria-label="المقرر" className="field" value={course} disabled={!person} onChange={e=>{setCourse(e.target.value);setMessage("");}}>
          <option value="">اختر المقرر</option>
          {data.courses.map(c=><option key={c.id} value={c.id}>{c.title} · {c.id.slice(0,8)}</option>)}
        </select>
      </label>
      {person&&subject&&<form key={actor+course+String(granted)} className="grid gap-3 md:col-span-2"
        onSubmit={e=>{e.preventDefault();void change(e.currentTarget);}}>
        <p className="break-all">{person.name} ({person.id}) · {subject.title} ({subject.id})</p>
        <p>{granted?"التفويض مسجل":"لا يوجد تفويض لهذا المقرر"}</p>
        {(person.eligible||granted)&&<>
          <label>سبب تغيير التفويض<input name="reason" className="field" required minLength={3} maxLength={300}/></label>
          <label><input type="checkbox" required/> تحققت من الموظف والمقرر ونطاق القراءة</label>
          <button className="min-h-11 rounded-lg bg-primary px-3 text-primary-foreground">{granted?"سحب التفويض":"منح تفويض التقارير"}</button>
        </>}
      </form>}
    </fieldset>
    <p role="status">{busy?"جارٍ التحقق…":message}</p>
  </section>;
}
