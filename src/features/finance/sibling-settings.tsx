"use client";

import {useState,type FormEvent} from "react";
import {createClient} from "@/lib/supabase/browser";
import {egpMinor} from "./money";

type Config={
  offers:{id:string;title:string;price:string}[];
  rule:null|{revision:number;offers:string[];fixed_minor:number;minimum_children:number;expires:string|null;reason:string};
};
export function SiblingSettings(){
  const [config,setConfig]=useState<Config|null>(null);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const rule=config?.rule;
  async function load(){
    setBusy(true);
    try{
      const {data,error}=await createClient().rpc("sibling_rule_options");
      if(error||!data)throw Error();
      setConfig(data);
      setMessage("");
    }catch{setMessage("تعذر عرض الإعدادات.");}
    finally{setBusy(false);}
  }
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy||!config)return;
    const fields=new FormData(event.currentTarget);
    const amount=Number(fields.get("amount"));
    const date=String(fields.get("expires"));
    if(amount>0&&(!date||!fields.has("offers")))return setMessage("حدد العروض ونهاية الخصم.");
    setBusy(true);
    try{
      const result=await createClient().rpc("configure_sibling_rule",{
        p_revision:rule?.revision??0,p_offers:fields.getAll("offers"),p_minimum:Number(fields.get("minimum")),
        p_minor:amount*100,p_expires:amount?new Date(date).toISOString():null,p_reason:fields.get("reason")
      });
      if(result.error||result.data!==true)throw Error();
      setConfig(null);
      setMessage("تم حفظ القرار.");
    }catch{setMessage("تعذر الحفظ. راجع السعر والصلاحية وحدّث الإعدادات.");}
    finally{setBusy(false);}
  }
  return <section className="soft-card space-y-3 p-4">
    <button type="button" disabled={busy} className="min-h-11 underline" onClick={load}>عرض إعدادات خصم الأشقاء</button>
    {config&&<form key={rule?.revision??0} className="grid gap-3" onSubmit={save}>
      <p>يُخصم مبلغ ثابت من كل بند مؤهل حسب عدد الأبناء في طلب السلة، حتى عند سداد الطلبات منفردة. أدخل صفرًا للإيقاف.</p>
      {rule?.expires&&<p>نهاية القرار السابق {new Date(rule.expires).toLocaleString("ar-EG")} · {rule.reason}</p>}
      {!config.offers.length&&<p>لا توجد عروض مجموعات مؤهلة.</p>}
      {config.offers.map(o=><label key={o.id}><input type="checkbox" name="offers" value={o.id} defaultChecked={rule?.offers.includes(o.id)}/> {o.title} · {egpMinor(o.price)}</label>)}
      <label>الحد الأدنى للأبناء<input className="field" name="minimum" type="number" required min="2" defaultValue={rule?.minimum_children??2}/></label>
      <label>الخصم بالجنيه لكل بند<input className="field" name="amount" type="number" required min="0" defaultValue={(rule?.fixed_minor??0)/100}/></label>
      <label>نهاية الخصم بتوقيت جهازك<input className="field" name="expires" type="datetime-local"/></label>
      <label>سبب القرار<input className="field" name="reason" required minLength={3} maxLength={400}/></label>
      <button className="min-h-11 underline" disabled={busy}>حفظ قرار الخصم</button>
    </form>}
    <p role="status">{message}</p>
  </section>;
}
