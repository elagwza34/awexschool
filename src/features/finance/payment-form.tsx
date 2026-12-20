"use client";

import { useRouter } from "next/navigation";
import { useRef,useState,type FormEvent } from "react";
import { paymentReference, sameReceipt } from "./payment-retry";
import { createClient } from "@/lib/supabase/browser";

type Method = { id: string; kind: string; label: string; instructions: string };
export function FilePayment({ order,payer,methods,installment=false,stage }: { stage?:number; installment?:boolean; order: string; payer: string; methods: Method[] }) {
  const router=useRouter();
  const [method,setMethod]=useState("");
  const [feedback,setFeedback]=useState("");
  const [pending,setPending]=useState(false);
  const busy = useRef(false);
  const retry=useRef<{ payload: string; id: string } | null>(null);
  const selected=methods.find(({id})=>id===method);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy.current) return;
    const data = new FormData(event.currentTarget);
    const reference = paymentReference(String(data.get("reference") ?? ""));
    if (!reference) {
      setFeedback("اكتب مرجعًا من حرفين إلى 100 باستخدام حروف إنجليزية أو أرقام أو الرموز . _ / -");
      return;
    }
    const payload = JSON.stringify([order, payer, method, reference]);
    if (retry.current?.payload !== payload) retry.current = { payload, id: crypto.randomUUID() };
    const requestId = retry.current.id;
    busy.current = true;
    setPending(true);
    setFeedback("");
    try {
      const client = createClient();
      let receipt: string | null = null;
      if (selected.kind !== "cash") {
        const file = data.get("receipt");
        if (!(file instanceof File) || !file.size || file.size > 262144 || !["image/jpeg", "image/png", "application/pdf"].includes(file.type)) {
          setFeedback("أرفق إيصالًا صالحًا بحجم لا يتجاوز 256 كيلوبايت.");
          return;
        }
        receipt = [payer, order, stage?"receipt-"+stage:"receipt"].join("/");
        const bucket = client.storage.from("finance-receipts");
        const upload = await bucket.upload(receipt, file, { upsert: false, contentType: file.type });
        if (upload.error) {
          const existing = await bucket.download(receipt);
          if (existing.error || !existing.data) {
            setFeedback("تعذّر حفظ الإيصال أو التحقق منه. حاول مرة أخرى.");
            return;
          }
          if (!(await sameReceipt(file, existing.data))) {
            setFeedback("يوجد إيصال مختلف لهذا الطلب. لم يتم إرسال الدفعة. راجع خدمة العملاء.");
            return;
          }
        }
      }
      const result = await client.rpc(stage?"pay_stage":installment?"pay_subject_installment":"finance_submit_payment", {
        ...(stage?{p_seq:stage}:{}),p_order: order, p_method: method, p_reference: reference, p_request: requestId, p_receipt: receipt,
      });
      if (result.error || !result.data) {
        setFeedback("تعذّر تسجيل الطلب. راجع المرجع وحالة الطلب.");
        return;
      }
      setFeedback("تم تسجيل الطلب للمراجعة.");
      router.refresh();
    } catch {
      setFeedback("تعذّر تأكيد نتيجة الدفع. تحقق من الاتصال وأعد المحاولة بنفس البيانات.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <form onSubmit={submit}>
    <fieldset disabled={pending} className="grid min-w-0 gap-2">
    <label className="grid gap-1">وسيلة الدفع<select value={method} onChange={event=>setMethod(event.target.value)} className="field" required>
      <option value="">اختر الوسيلة</option>{methods.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
    </select></label>
    {selected && <p className="whitespace-pre-wrap">{selected.instructions}</p>}
    <label className="grid gap-1">مرجع المعاملة أو رقم الإيصال<input className="field" name="reference" dir="ltr" required maxLength={100} /></label>
    {!!selected && selected.kind!=="cash" && <label className="grid gap-1">الإيصال<input type="file" name="receipt" accept="image/jpeg,image/png,application/pdf" required /></label>}
    <button type="submit" className="min-h-11 text-primary underline" disabled={pending || !selected}>إرسال للمراجعة</button>
    </fieldset>
    {feedback && <p role="status">{feedback}</p>}
  </form>;
}

export function ReceiptDownload({ objectKey }: { objectKey: string }) {
  const [error,setError]=useState(false);
  const revokeRef = useRef<number | null>(null);
  async function download() {
    if (revokeRef.current) {
      window.clearTimeout(revokeRef.current);
      revokeRef.current = null;
    }
    const result=await createClient().storage.from("finance-receipts").download(objectKey);
    setError(Boolean(result.error));
    if (!result.data) return;
    const url=URL.createObjectURL(result.data);
    const anchor=document.createElement("a");
    anchor.href=url;
    anchor.download="receipt";
    anchor.click();
    revokeRef.current = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      revokeRef.current = null;
    }, 5000);
  }
  return <><button type="button" className="min-h-11 text-primary underline" onClick={()=>void download()}>تنزيل الإيصال</button>
    {error && <p role="alert">تعذّر تنزيل الإيصال.</p>}</>;
}
