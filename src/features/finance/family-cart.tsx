"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { egpMinor } from "./money";

type Line = {student:string; offer:string; price:string};
type Props = {
  students:{id:string;name:string}[];
  offers:{id:string;title:string;course_title:string;price_minor:string}[];
};

export function FamilyCart({students,offers}:Props){
  const router=useRouter();
  const [lines,setLines]=useState<Line[]>([]);
  const [request,setRequest]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  if(!students.length||!offers.length)return null;
  function change(next:Line[]){
    setRequest(crypto.randomUUID());
    setLines(next);
    setMessage("");
  }
  async function submit(){
    if(!request||!lines.length||busy)return;
    setBusy(true);
    try{
      const result=await createClient().rpc("place_family_cart",{p_request:request,p_lines:lines});
      if(result.error||result.data?.length!==lines.length){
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
    {!!lines.length&&<button type="button" className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground" disabled={busy} onClick={submit}>
      تسجيل الطلبات · {egpMinor(lines.reduce((sum,l)=>sum+BigInt(l.price),BigInt(0)))}
    </button>}
    <p role="status">{message}</p>
  </section>;
}
