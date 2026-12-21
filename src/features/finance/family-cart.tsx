"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";
import { egpMinor } from "./money";

type Line = {student:string; offer:string; price:string;package?:string;until?:string;class?:string;session?:string;title?:string};
type Quote = Pick<Line,'student'|'offer'> & {session?:string;net:string;discount:string;until:string|null};
type Package={id:string;student:string;title:string;grade:string;term:string;track:string;items:{id:string;title:string}[]};
type Props = {
  packages?:Package[];
  sessions?:{student:string;class:string;name:string;offer:string;unit:string;sessions:{id:string;title:string;starts:string}[]}[];
  students:{id:string;name:string}[];
  offers:{id:string;title:string;course_title:string;price_minor:string}[];
};

export function FamilyCart({students,offers,sessions=[],packages=[]}:Props){
  const router=useRouter();
  const [lines,setLines]=useState<Line[]>([]);
  const [quote,setQuote]=useState<Quote[]>([]);
  const [request,setRequest]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const choices=sessions.flatMap(group=>group.sessions.map(slot=>({
    student:group.student,class:group.class,offer:group.offer,session:slot.id,price:group.unit,
    title:group.name+" · "+slot.title+" · "+new Date(slot.starts).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})
  })));
  if(!students.length||(!offers.length&&!choices.length&&!packages.length))return null;
  const services=lines.filter(line=>!line.package).map(line=>({...line,title:undefined}));
  const terms=lines.filter(line=>line.package);
  const mixed=lines.some(line=>line.session);
  function change(next:Line[]){
    setQuote([]);
    setRequest(crypto.randomUUID());
    setLines(next);
    setMessage("");
  }
  async function addTerm(pack:Package,form:HTMLFormElement,full:boolean,upgrade=false){
    if(busy||lines.length>=50)return;
    const selected=new FormData(form).getAll("subjects");
    if(!full&&!selected.length)return setMessage("اختر مادة واحدة على الأقل.");
    if(upgrade&&!full&&selected.length<2)return setMessage("حدد المواد المدفوعة والمواد الجديدة معًا للترقية.");
    setBusy(true);
    try{
      const args={p_student:pack.student,p_package:pack.id,p_offers:full?[]:selected};
      const {data,error}=upgrade?await createClient().rpc("family_upgrade_price",args):
        await createClient().rpc("family_term_price",{...args,p_full:full});
      if(upgrade&&(error||!data?.credit))return setMessage("الترقية غير متاحة لهذا الاختيار. راجع الإدارة للتحقق من الرصيد والأقساط والاستردادات.");
      if(error||!data?.offer)return setMessage("تعذّر تسعير الباقة. راجع الأهلية والتوافر.");
      const detail=data.lines.map((part:{offer:string;amount:string})=>
        pack.items.find(item=>item.id===part.offer)?.title+" "+egpMinor(part.amount)).join("، ");
      change([...lines,{student:pack.student,package:pack.id,offer:data.offer,price:data.net,until:data.until,title:pack.title+" · "+(upgrade?"ترقية بقيمة "+egpMinor(data.amount)+" بعد احتساب رصيد "+egpMinor(data.credit)+" · المتبقي ":"")+detail}]);
    }catch{setMessage("تعذر الاتصال. أعد طلب السعر.");}
    finally{setBusy(false);}
  }
  async function submit(){
    if(!request||!lines.length||busy)return;
    setBusy(true);
    try{
      if(!quote.length){
        const preview=services.length?await createClient().rpc(mixed?"family_service_quote":"family_cart_quote",{p_lines:services}):{data:[],error:null};
        if(preview.error||preview.data?.length!==services.length){
          setMessage("تعذر تسعير السلة. راجع الأسعار وصلاحية الحجز.");
          return;
        }
        setQuote([...preview.data,...terms.map(item=>({student:item.student,offer:item.offer,net:item.price,discount:"0",until:item.until??null}))]);
        setMessage("راجع صافي كل طلب قبل التأكيد. خصم الأشقاء للعروض المؤهلة حسب عدد الأبناء في السلة.");
        return;
      }
      const params={p_request:request,p_lines:services,p_quote:quote.filter(row=>!terms.some(t=>row.offer===t.offer))};
      const result=terms.length?await createClient().rpc("checkout_family_packages",{...params,p_terms:terms.map(item=>item.offer)}):
        await createClient().rpc(mixed?"checkout_family_services":"checkout_family_quote",params);
      if(result.error||result.data?.length!==lines.length){
        if(result.error?.message==="stale_cart"){change(services.length?lines.filter(l=>!l.package):[]);setMessage("تغير السعر أو انتهت المهلة. أضف الباقات مجددًا.");return;}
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
    <h3 className="font-bold">سلة الأسرة للمجموعات والتقوية</h3>
    <p>تُجمع حصص التقوية لكل ابن وفصل في حجز مستقل. تسجيل الطلب لا يخصم مبلغًا ولا يضمن مقعدًا.</p>
    {packages.map(pack=><details key={pack.student+pack.id}>
      <summary className="cursor-pointer py-2">
        {students.find(s=>s.id===pack.student)?.name} · {pack.grade} · {pack.track==="arabic"?"عربي":"لغات"} · {pack.term} · {pack.title}
      </summary>
      <form className="grid gap-2" onSubmit={e=>{e.preventDefault();void addTerm(pack,e.currentTarget,false);}}>
        {pack.items.map(item=><label key={item.id}><input type="checkbox" name="subjects" value={item.id}/> {item.title}</label>)}
        <fieldset className="flex flex-wrap gap-4" disabled={busy||lines.length>=50||terms.some(item=>item.student===pack.student&&item.package===pack.id)}>
          <button type="button" className="min-h-11 underline" onClick={e=>void addTerm(pack,e.currentTarget.form!,true)}>إضافة الترم كاملًا</button>
          <button className="min-h-11 underline">إضافة المواد المحددة</button>
          <button type="button" className="min-h-11 underline" onClick={e=>void addTerm(pack,e.currentTarget.form!,false,true)}>ترقية إلى المواد المحددة</button>
          <button type="button" className="min-h-11 underline" onClick={e=>void addTerm(pack,e.currentTarget.form!,true,true)}>ترقية إلى الترم الكامل</button>
        </fieldset>
        <p>للترقية اختر المواد المدفوعة والجديدة معًا، أو الترم الكامل. تُراجع أهلية صافي مدفوعاتك لكل ابن قبل التأكيد.</p>
      </form>
    </details>)}
    {!!choices.length&&<details><summary className="cursor-pointer py-2">إضافة حصص تقوية بتوقيت القاهرة</summary>
      {choices.map(item=><button type="button" key={item.student+item.session}
        className="block min-h-11 text-start underline" disabled={busy||lines.length>=50||lines.some(l=>l.student===item.student&&l.session===item.session)}
        onClick={()=>change([...lines,item])}>
        {students.find(s=>s.id===item.student)?.name} · {item.title} · {egpMinor(item.price)}
      </button>)}
    </details>}
    {!!offers.length&&<form className="grid gap-2 md:grid-cols-3" onSubmit={event=>{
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
    </form>}
    {lines.map((l,i)=><div key={l.student+(l.session??l.offer)} className="flex flex-wrap justify-between gap-2">
      <span>{students.find(s=>s.id===l.student)?.name} · {l.title??offers.find(o=>o.id===l.offer)?.title} · {egpMinor(l.price)}</span>
      <button type="button" disabled={busy} onClick={()=>change(lines.filter((_,j)=>j!==i))} className="min-h-11 underline">حذف البند</button>
    </div>)}
    {quote.map(item=><p key={item.student+(item.session??item.offer)}>
      {students.find(s=>s.id===item.student)?.name} · {lines.find(l=>l.offer===item.offer&&l.student===item.student&&l.session===item.session)?.title??offers.find(o=>o.id===item.offer)?.title} · {terms.some(t=>t.offer===item.offer)?"سعر الباقة":"خصم "+egpMinor(item.discount)} · الصافي {egpMinor(item.net)}
      {item.until&&" · حتى "+new Date(item.until).toLocaleString("ar-EG")}
    </p>)}
    {!!lines.length&&<button type="button" className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground" disabled={busy} onClick={submit}>
      {quote.length?'تأكيد الطلبات':'مراجعة السعر'} · {egpMinor(quote.length?quote.reduce((sum,item)=>sum+BigInt(item.net),BigInt(0)):lines.reduce((sum,l)=>sum+BigInt(l.price),BigInt(0)))}
    </button>}
    <p role="status">{message}</p>
  </section>;
}
