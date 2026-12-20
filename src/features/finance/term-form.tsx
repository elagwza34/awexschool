"use client";
import {startTransition,useActionState,useState} from "react";
import {termAction} from "./term-actions";
import {egpMinor} from "./money";

type Package={upgradable?:boolean;id:string;label:string;term:string;grade:string;stage:string;track:string;items:{offer:string;title:string;policy:string;base:string}[]};
export function TermForm({packages,admin}:{packages:Package[];admin:boolean}){
 const [state,submit,pending]=useActionState(termAction,{message:""});
 const [count,setCount]=useState(1);
 const [kind,setKind]=useState("single");
 const [choice,choose]=useState<string[]>([]);
 const [selected,setSelected]=useState<string[]>([]);
 const [fresh,setFresh]=useState(false);
 const quote=state.quote&&fresh&&!pending?JSON.parse(state.quote):null;
 const filters=["stage","grade","track","term","id"] as const;
 const matching=(index:number)=>packages.filter(p=>filters.slice(0,index).every((f,i)=>p[f]===choice[i]));
 const pack=matching(5)[0];
 if(!admin&&!packages.length)return null;
 return <form action={submit} onSubmit={event=>{
   if(admin)return;
   // A quote is an intermediate step. Keep the same form values for confirmation.
   event.preventDefault();
   const payload=new FormData(event.currentTarget,(event.nativeEvent as SubmitEvent).submitter);
   startTransition(()=>submit(payload));
 }} onChange={()=>setFresh(false)} className="soft-card grid gap-3 p-4">
 <h2 className="font-bold">{admin?"نشر باقة دراسية":"حجز مواد الترم"}</h2>
 {admin?<><label>اسم المسار<input name="label" className="field" required/></label>
 <label>مدة صلاحية العرض وحجز المقعد بالدقائق<input name="minutes" className="field" type="number" min="1" required/></label>
 <label>الترم<input name="term" className="field" required/></label>
 <p>القيم بالقروش. اختر عروض مجموعات منشورة من صف ولغة واحدة، بمادة مختلفة لكل عرض.</p>
 {Array.from({length:count},(_,i)=><fieldset className="grid gap-2 sm:grid-cols-2" key={i}>
 <legend>المادة {i+1}</legend>
 <label>معرف العرض<input className="field" name="offer" required/></label>
 <label>سعر المسار (فارغ لسعر العرض)<input className="field" name="path" pattern="[0-9]+"/></label>
 <label>طريقة التسعير<select name="policy" className="field"><option value="fixed">ثابت</option><option value="proportional">نسبي</option><option value="hybrid">مركب</option></select></label>
 <label>المحتوى الثابت للمركب<input className="field" name="content" pattern="[0-9]+"/></label>
 <label>الحد الأدنى<input className="field" name="minimum" pattern="[0-9]+" required/></label></fieldset>)}
 <button type="button" onClick={()=>setCount(count+1)}>إضافة مادة</button>
 {count>1&&<button type="button" onClick={()=>setCount(count-1)}>إزالة آخر مادة</button>}
 <label>خصم المواد المتعددة<input className="field" name="multi" required pattern="[0-9]+"/></label>
 <label>خصم الترم الكامل<input className="field" name="full" required pattern="[0-9]+"/></label>
 <label><input type="checkbox" name="upgrade"/> السماح بالترقية للترم بخصم صافي المدفوع المؤكد للمواد النشطة بعد الاسترداد وتوزيع الفرق نسبيًا على المواد الجديدة مع تقريب تراكمي للجنيه.</label>
 <button disabled={pending} name="action" value="publish" className="min-h-11 rounded-lg border">نشر الباقة</button></>:<>
 {filters.map((key,i)=><label key={key}>{["المرحلة","الصف","لغة الدراسة","الترم","المسار"][i]}
 <select name={key==="id"?"package":key} className="field" value={choice[i]??""} required
 onChange={e=>{setKind("single");setSelected([]);choose([...choice.slice(0,i),e.target.value]);}}><option value="">اختر</option>
 {[...new Map(matching(i).map(p=>[p[key],p])).values()].map(p=><option key={p[key]} value={p[key]}>{key==="id"?p.label:key==="track"?p.track==="arabic"?"عربي":"لغات":p[key]}</option>)}</select></label>)}
 {pack&&<><label>نوع الحجز<select className="field" name="kind" value={kind} onChange={e=>{setSelected([]);setKind(e.target.value);}}>
 <option value="single">مادة واحدة</option><option value="multi">عدة مواد</option><option value="term">الترم كاملًا</option>{pack.upgradable&&<option value="upgrade">ترقية اشتراكي إلى الترم الكامل</option>}</select></label>
 {pack.items.map(i=><label key={i.offer+kind}>{kind!=="term"&&kind!=="upgrade"&&<input name="selected" type={kind==="single"?"radio":"checkbox"} value={i.offer} checked={selected.includes(i.offer)}
 onChange={e=>setSelected(kind==="single"?[i.offer]:e.target.checked?[...selected,i.offer]:selected.filter(id=>id!==i.offer))}/>} {i.title} · {egpMinor(i.base)} قبل الخصم والتسعير</label>)}
 <button name="action" value="quote" disabled={pending} onClick={()=>setFresh(true)} className="min-h-11 rounded-lg border">احسب السعر</button>
 {quote&&<><input name="request" type="hidden" value={state.request}/><input name="quote" type="hidden" value={state.quote}/>
 {quote.lines.map((line:{offer:string;amount:string;n:number;r:number;allocation?:{day:number;time:string}})=><p key={line.offer}>{pack.items.find(i=>i.offer===line.offer)?.title} · {line.allocation&&["","الإثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت","الأحد"][line.allocation.day]} {line.allocation?.time?.slice(0,5)} · {line.r} من {line.n} متبقية · {egpMinor(line.amount)}</p>)}
 {state.until&&<p>العرض صالح حتى {new Date(state.until).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})} بتوقيت القاهرة. بعد التأكيد يُحجز المقعد لمدة {state.minutes} دقيقة.</p>}
 {quote.credit&&<p>سعر الترم {egpMinor(quote.term_total)} · صافي الرصيد المحتسب {egpMinor(quote.credit)}. يقتصر الحجز على المواد الجديدة.</p>}
 <strong>الإجمالي {egpMinor(quote.total)}</strong>
 <button name="action" value="accept" disabled={pending} className="min-h-11 rounded-lg bg-primary text-white">تأكيد طلب الحجز</button></>}</>}
 </>}
 <p role="status" className="break-words">{state.message}</p></form>;
}
