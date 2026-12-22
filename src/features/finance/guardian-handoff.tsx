"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type Receipt = {
  receipt: string; confirmed: string; paid: string; currency: string;
  refunds: {id:string; amount:string; status:"pending"|"approved"|"rejected"|"settled"}[];
};
type Statement = {issue:string;receipts:Receipt[]};
const labels = {pending:"قيد المراجعة",approved:"معتمد دون صرف",rejected:"مرفوض",settled:"مردود"};
function amount(value:bigint,currency:string) {
  return (value/BigInt(100)).toString()+"."+(value%BigInt(100)).toString().padStart(2,"0")+" "+currency;
}

function statementText(doc:Statement) {
  const totals = new Map<string,bigint>();
  const lines=["AWEX SCHOOL","كشف الدفعات المؤكدة ضمن نطاق التفويض",doc.issue];
  for (const row of doc.receipts) {
    const date = new Date(row.confirmed).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"});
    let net = BigInt(row.paid);
    lines.push("", "إيصال "+row.receipt, date+" · "+amount(net,row.currency));
    for (const refund of row.refunds) {
      if(refund.status==="settled")net-=BigInt(refund.amount);
      lines.push(labels[refund.status]+" · "+amount(BigInt(refund.amount),row.currency)+" · "+refund.id);
    }
    totals.set(row.currency,(totals.get(row.currency)??BigInt(0))+net);
  }
  for (const [currency,net] of totals) lines.push("", "صافي المدفوع بعد المبالغ المردودة فعليًا "+amount(net,currency));
  return lines.join("\n");
}

export function GuardianHandoff({closure}:{closure:string}) {
  const [doc,setDoc]=useState<Statement|null>(null);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const panel=useRef<HTMLDetailsElement>(null);
  const generation=useRef(0);
  useEffect(()=>{
    const parent=panel.current?.parentElement?.closest("details");
    function clear(){ generation.current++;setDoc(null);setMessage(""); }
    function toggle(){if(!parent?.open||!panel.current?.open)clear();}
    parent?.addEventListener("toggle",toggle);
    const node=panel.current;
    node?.addEventListener("toggle",toggle);
    window.addEventListener("pagehide",clear);
    return ()=>{
      parent?.removeEventListener("toggle",toggle);
      node?.removeEventListener("toggle",toggle);
      window.removeEventListener("pagehide",clear);
    };
  },[]);
  async function submit(form:HTMLFormElement) {
    if(busy)return;
    const version=generation.current;
    setBusy(true);setMessage("");
    try{
      const {data,error}=await createClient().rpc("guardian_handoff",{
        p_exit:closure,p_action:doc?"deliver":"issue",
        p_reference:new FormData(form).get("reference"),p_issue:doc?.issue??null,
      });
      if(version!==generation.current)return;
      if(error||!data||(doc?data.delivered!==doc.issue:!data.issue||!Array.isArray(data.receipts))){
        setMessage("تعذّر إتمام الإجراء. تحقّق من تفويض التقارير والمرجع وحالة الإغلاق والدفعات المؤكدة.");
        return;
      }
      form.reset();
      if(doc){setDoc(null);setMessage("تم تسجيل التسليم اليدوي.");}
      else setDoc(data);
    }catch{setMessage("تحقق من سجل الإجراء قبل إعادة المحاولة.");}
    finally{setBusy(false);}
  }
  function printCopy() {
    if(!doc)return;
    const win=window.open("","_blank");
    if(!win){setMessage("تعذّر فتح نافذة الطباعة.");return;}
    win.opener=null;
    win.document.documentElement.dir="rtl";
    const output=win.document.createElement("pre");
    output.style.whiteSpace="pre-wrap";
    output.style.overflowWrap="anywhere";
    output.textContent=statementText(doc);
    win.document.body.appendChild(output);
    win.onafterprint=()=>win.close();
    win.print();
  }
  return <details ref={panel} className="rounded-lg border border-border p-3">
    <summary className="cursor-pointer font-semibold">تسليم المستندات المالية يدويًا</summary>
    <p>تحقق من هوية الدافع حضوريًا. سجّل مرجعًا داخليًا فقط دون رقم هوية أو كلمة مرور أو رمز تحقق.</p>
    {doc&&<>
      <pre className="whitespace-pre-wrap break-all">{statementText(doc)}</pre>
      <button type="button" className="min-h-11 underline" onClick={printCopy}>طباعة الكشف والإيصالات فقط</button>
    </>}
    <form autoComplete="off" key={doc?.issue??"new"} className="grid gap-2" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}>
      <label>{doc?"مرجع تسليم المستند للدافع":"مرجع تحقق جديد من هوية الدافع"}
        <input className="field" required name="reference" minLength={6} maxLength={80} pattern="[a-zA-Z0-9_\-]{6,80}" dir="ltr"/></label>
      <label><input type="checkbox" required/> {doc?"سلّمت المستند يدويًا للدافع بعد التحقق":"تحققت من الهوية وأهلية الاستلام"}</label>
      <button disabled={busy} className="min-h-11 rounded-lg bg-primary px-3 text-primary-foreground">{doc?"تأكيد تسجيل التسليم":"إصدار الكشف والإيصالات"}</button>
    </form>
    <p role="status">{message}</p>
    <Link className="underline" href="/finance?tab=claims">متابعة طلبات الاسترداد وفق التفويض المالي</Link>
  </details>;
}
