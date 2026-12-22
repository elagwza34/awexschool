"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

type Props = { request: string } | { student: string; sources: {item:string; label:string}[] };

export function TransferTerms(props:Props) {
  const router = useRouter();
  const [pending,setPending] = useState(false);
  const [notice,setNotice] = useState("");
  const token = useRef("");
  const review = "request" in props;
  if (!review && !props.sources.length) return null;

  async function save(form:HTMLFormElement) {
    if (pending) return;
    setPending(true);
    setNotice("");
    const values = new FormData(form);
    try {
      const db = createClient();
      if (!token.current) token.current = crypto.randomUUID();
      const result = "request" in props
        ? await db.rpc("answer_transfer_terms",{p_id:props.request,p_financial:values.get("financial"),p_decision:values.get("body")})
        : await db.rpc("request_transfer_terms",{p_student:props.student,p_item:values.get("item"),p_body:values.get("body"),p_token:token.current});
      if (result.error || result.data!==true) {
        setNotice("تعذّر الحفظ. راجع الطلبات المفتوحة وصلاحية الاشتراك.");
        return;
      }
      form.reset();
      token.current="";
      setNotice(review?"تم إرسال نتيجة المراجعة.":"أُرسل طلب المراجعة للإدارة. تابع الرد في السجل.");
      router.refresh();
    } catch {
      setNotice("تحقق من سجل الطلبات قبل إعادة المحاولة.");
    } finally {
      setPending(false);
    }
  }
  return <details className="rounded-lg border border-border p-3">
    <summary className="cursor-pointer font-semibold">{review?"الرد على طلب مراجعة الشروط":"طلب مراجعة نقل بشروط مختلفة"}</summary>
    <p>المراجعة لا تنقل الطالب ولا تغيّر الاشتراك أو الرسوم.</p>
    <form className="grid gap-3 py-3" onChange={()=>{token.current="";}}
      onSubmit={e=>{e.preventDefault();void save(e.currentTarget);}}>
      {review?<label>نتيجة المراجعة المالية المصرح بمشاركتها
        <textarea className="field" name="financial" minLength={3} maxLength={220} required/>
      </label>:<label>المجموعة الحالية
        <select className="field" name="item" required defaultValue="">
          <option disabled value="">اختر المجموعة</option>
          {props.sources.map(source=><option key={source.item} value={source.item}>{source.label}</option>)}
        </select>
      </label>}
      <label>{review?"رد الإدارة والخطوة التالية":"الشروط المطلوبة وسبب النقل"}
        <textarea className="field" name="body" minLength={3} maxLength={review?220:500} required/>
      </label>
      <button className="min-h-11 rounded-lg bg-primary px-3 text-primary-foreground" disabled={pending}>
        {review?"تسجيل المراجعة وإبلاغ صاحب الطلب":"إرسال للمراجعة المالية والإدارية"}
      </button>
    </form>
    <p role="status">{pending?"جارٍ الحفظ…":notice}</p>
  </details>;
}
