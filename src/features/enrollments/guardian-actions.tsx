"use client";

import {useState,type FormEvent} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/lib/supabase/browser";

type Change="learner_record"|"transfer"|"attendance_review"|"excuse";
type Options={
  grades:{id:string;name:string}[]|null;
  moves:{item:string;target:string;description:string}[]|null;
  marks:{session:string;title:string;date:string;status:string}[]|null;
  history:{correction?:{previous:string;current:string;at:string}|null;id:string;date:string;body:string;decision:boolean|null;note:string|null;reply:string|null;kind:Change;escalated:string|null}[];
};
const titles={learner_record:"تصحيح بيانات الابن",transfer:"طلب نقل المجموعة",attendance_review:"اعتراض على الحضور",excuse:"عذر غياب"};
const marks:Record<string,string>={absent:"غائب",present:"حاضر",late:"متأخر"};
const date=(s:string)=>new Date(s).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"});
const button="rounded-lg bg-primary px-4 py-2 min-h-11 text-primary-foreground";

export function GuardianActions({student,data,year}:{student:string;data:Options;year:number}){
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const router=useRouter();
  const absent=data.marks?.filter(m=>m.status==="absent")??[];
  async function submit(kind:Change|"escalate",details:object,reason:string|null,form?:HTMLFormElement){
    if(busy)return;
    setBusy(true);
    setMessage("");
    try{
      const result=await createClient().rpc("guardian_academic_request",{p_student:student,p_kind:kind,p_details:details,p_reason:reason,p_token:crypto.randomUUID()});
      if(result.error||result.data!==true){
        setMessage("تعذّر الحفظ. راجع الصلاحيات والطلبات المفتوحة وحالة الحصص.");
        return;
      }
      form?.reset();
      setMessage(kind==="escalate"?"تم التصعيد للإدارة.":"تم إرسال الطلب للمراجعة. تابع القرار في السجل.");
      router.refresh();
    }catch{setMessage("انقطع الاتصال. راجع السجل قبل إعادة المحاولة.");}
    finally{setBusy(false);}
  }
  function send(event:FormEvent<HTMLFormElement>,kind:Change){
    event.preventDefault();
    const form=event.currentTarget;
    const fields=new FormData(form);
    const reason=String(fields.get("reason")??"").trim();
    if(reason.length<3)return setMessage("اكتب سبب الطلب.");
    const choice=data.moves?.[Number(fields.get("move"))];
    const sessions=fields.getAll("sessions");
    if(kind==="excuse"&&!sessions.length)return setMessage("اختر حصة واحدة على الأقل.");
    const details=kind==="excuse"?{sessions}:kind==="transfer"?{item:choice?.item,target:choice?.target}:
      kind==="learner_record"?{name:fields.get("name"),grade:fields.get("grade"),year:fields.get("year")}:
      {session:fields.get("session"),desired:fields.get("desired")};
    void submit(kind,details,reason,form);
  }
  return <details className="space-y-3 border-t pt-3">
    <summary className="cursor-pointer font-bold text-primary">طلبات الابن وسجل المراجعة</summary>
    {(["learner_record","transfer","attendance_review","excuse"] as const).map(kind=>{
      if(!(kind==="learner_record"?data.grades?.length:kind==="transfer"?data.moves?.length:
        kind==="excuse"?absent.length:data.marks?.length))return null;
      return <details key={kind} className="border-b py-2">
        <summary className="min-h-11 cursor-pointer">{titles[kind]}</summary>
        <form onSubmit={e=>send(e,kind)} className="grid min-w-0 gap-3">
          {kind==="learner_record"&&<>
            <label>الاسم الصحيح<input className="field" name="name" required minLength={2} maxLength={80}/></label>
            <label>الصف الصحيح<select className="field" name="grade" required defaultValue="">
              <option disabled value="">اختر الصف</option>{data.grades?.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
            </select></label>
            <label>سنة بداية الدراسة عند عدم وجود سجل سابق<select name="year" className="field" required defaultValue="">
              <option value="" disabled>اختر السنة</option>{[year-1,year].map(y=><option key={y}>{y}</option>)}
            </select></label>
          </>}
          {kind==="transfer"&&<label>المجموعات المتكافئة المتاحة<select name="move" required defaultValue="" className="field">
            <option disabled value="">اختر موعد النقل</option>{data.moves?.map((m,i)=><option value={i} key={m.item+m.target}>{m.description}</option>)}
          </select></label>}
          {kind==="excuse"&&<fieldset><legend>اختر الحصص ذات العذر المشترك. تُراجع كل حصة على حدة.</legend>
            {absent.map(m=><label className="flex min-h-11 items-center gap-2" key={m.session}>
              <input name="sessions" type="checkbox" value={m.session}/>{m.title} · {date(m.date)}
            </label>)}
          </fieldset>}
          {kind==="attendance_review"&&<>
            <label>الحصة والحالة المعتمدة<select required className="field" name="session" defaultValue="">
              <option value="" disabled>اختر الحصة</option>{data.marks?.map(m=><option key={m.session} value={m.session}>{m.title} · {date(m.date)} · {marks[m.status]}</option>)}
            </select></label>
            <label>الحالة المطلوبة<select className="field" required name="desired" defaultValue="">
              <option value="" disabled>اختر التصحيح</option>{Object.entries(marks).map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select></label>
          </>}
          <label>سبب الطلب<textarea name="reason" className="field" minLength={3} maxLength={300} required/></label>
          <button className={button} disabled={busy}>إرسال للمراجعة</button>
        </form>
      </details>;
    })}
    <p role="status">{busy?"جارٍ الحفظ…":message}</p>
    <h3 className="font-bold">سجل طلباتي</h3>
    {!data.history.length&&<p>لا توجد طلبات سابقة في نطاق صلاحياتك.</p>}
    {data.history.map(h=><div key={h.id} className="space-y-1 border-t py-2">
      <p>{titles[h.kind]} · {date(h.date)} · {h.decision===null?h.escalated?"قيد مراجعة الإدارة":"قيد المراجعة":h.decision?h.kind==="transfer"&&h.body.startsWith("مراجعة شروط نقل مختلفة دون تنفيذ · ")?"تمت المراجعة":"مقبول":"مرفوض"}</p>
      <p className="whitespace-pre-wrap">{h.body}</p>
      {h.note&&h.kind==="attendance_review"&&<p>رد المدرس · {h.note}</p>}
      {h.kind==="attendance_review"&&h.decision&&h.correction&&
        <p>تغيّر الحضور من {marks[h.correction.previous]} إلى {marks[h.correction.current]} · <time dateTime={h.correction.at}>{date(h.correction.at)}</time></p>}
      {h.reply&&<p>القرار · {h.reply}</p>}
      {h.kind==="attendance_review"&&h.note&&!h.escalated&&h.decision===null&&
        <button disabled={busy} className={button} onClick={()=>submit("escalate",{id:h.id},null)}>تصعيد للإدارة</button>}
    </div>)}
  </details>;
}
