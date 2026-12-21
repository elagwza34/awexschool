"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { egpMinor } from "./money";

type Line = {student:string; offer:string; price:string};
type Quote = Pick<Line,'student'|'offer'> & {net:string;discount:string;until:string|null};
type Props = {
  students:{id:string;name:string}[];
  offers:{id:string;title:string;course_title:string;price_minor:string}[];
};

export function FamilyCart({students,offers}:Props){
  const router=useRouter();
  const [lines,setLines]=useState<Line[]>([]);
  const [quote,setQuote]=useState<Quote[]>([]);
  const [request,setRequest]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  if(!students.length||!offers.length)return null;
  function change(next:Line[]){
    setQuote([]);
    setRequest(crypto.randomUUID());
    setLines(next);
    setMessage("");
  }
  async function submit(){
    if(!request||!lines.length||busy)return;
    setBusy(true);
    try{
      if(!quote.length){
        const preview=await createClient().rpc("family_cart_quote",{p_lines:lines});
        if(preview.error||preview.data?.length!==lines.length){
          setMessage("تعذر تسعير السلة. راجع الأسعار وصلاحية الحجز.");
          return;
        }
        setQuote(preview.data);
        setMessage("راجع صافي كل طلب قبل التأكيد. خصم الأشقاء للعروض المؤهلة حسب عدد الأبناء في السلة.");
        return;
      }
      const result=await createClient().rpc("checkout_family_quote",{p_request:request,p_lines:lines,p_quote:quote});
      if(result.error||result.data?.length!==lines.length){
        if(result.error?.message==='stale_cart')setQuote([]);
        setMessage("تعذر تأكيد السلة. راجع الطلبات السابقة والأسعار والمقاعد قبل إعادة المحاولة.");
        return;
      }
      change([]);
      setMessage("تم تسجيل الطلبات. تابع دفع كل طلب على حدة من طلبات الاشتراك.");
      router.refresh();
    }catch{
      setMessage("انقطع الاتصال. أعد تأكيد نفس السلة للتحقق من الطلبات.");
    }finally{setBusy(false);}
  }
  return <section className="soft-card space-y-3 p-4">
    <h3 className="font-bold">سلة الأسرة للمجموعات</h3>
    <p>لكل ابن طلب مستقل. تسجيل الطلب لا يخصم مبلغًا ولا يضمن مقعدًا.</p>
    <form className="grid gap-2 md:grid-cols-3" onSubmit={event=>{
      event.preventDefault();
      const data=new FormData(event.currentTarget);
      const student=String(data.get("child"));
      const offer=offers.find(o=>o.id===data.get("product"));
      if(!offer||busy)return;
      if(lines.some(l=>l.student===student&&l.offer===offer.id))return setMessage("العرض موجود لهذا الابن بالفعل.");
      change([...lines,{student,offer:offer.id,price:offer.price_minor}]);
    }}>
      <label>الابن<select required name="child" className="field">{students.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>عرض المجموعة<select required name="product" className="field">{offers.map(o=><option key={o.id} value={o.id}>{o.title} · {o.course_title} · {egpMinor(o.price_minor)}</option>)}</select></label>
      <button disabled={busy||lines.length>=50} className="min-h-11 underline">إضافة للسلة</button>
    </form>
    {lines.map((l,i)=><div key={l.student+l.offer} className="flex flex-wrap justify-between gap-2">
      <span>{students.find(s=>s.id===l.student)?.name} · {offers.find(o=>o.id===l.offer)?.title} · {egpMinor(l.price)}</span>
      <button type="button" disabled={busy} onClick={()=>change(lines.filter((_,j)=>j!==i))} className="min-h-11 underline">حذف البند</button>
    </div>)}
    {quote.map(item=><p key={item.student+item.offer}>
      {students.find(s=>s.id===item.student)?.name} · {offers.find(o=>o.id===item.offer)?.title} · خصم {egpMinor(item.discount)} · الصافي {egpMinor(item.net)}
      {item.until&&" · حتى "+new Date(item.until).toLocaleString("ar-EG")}
    </p>)}
    {!!lines.length&&<button type="button" className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground" disabled={busy} onClick={submit}>
      {quote.length?'تأكيد الطلبات':'مراجعة السعر'} · {egpMinor(quote.length?quote.reduce((sum,item)=>sum+BigInt(item.net),BigInt(0)):lines.reduce((sum,l)=>sum+BigInt(l.price),BigInt(0)))}
    </button>}
    <p role="status">{message}</p>
  </section>;
}
