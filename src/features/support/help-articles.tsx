"use client";
import {useEffect,useState,type FormEvent} from "react";
import {createClient} from "@/lib/supabase/browser";

type Article={id:string;category:string;title:string;body:string;published:boolean};
const categories={general:"عام",technical:"تقني",registration:"التسجيل",enrollment:"الاشتراكات"};

export function HelpArticles({admin=false,query="",category=""}:{admin?:boolean;query?:string;category?:string}){
 const [rows,setRows]=useState<Article[]>([]);
 const [notice,message]=useState("");
 const [revision,reload]=useState(0);
 useEffect(()=>{
   let active=true;
   void Promise.resolve(createClient().rpc("student_help_articles")).then(({data,error})=>{
     if(!active)return;
     if(error)message("تعذر تحميل مقالات المساعدة.");
     else setRows(Array.isArray(data)?data:[]);
   });
   return ()=>{active=false;};
 },[revision]);
 async function submit(e:FormEvent<HTMLFormElement>,id?:string){
   e.preventDefault();
   const form=e.currentTarget;
   const input=new FormData(form);
   const {data,error}=await createClient().rpc("manage_help_article",{p_id:id??null,p_title:input.get("title"),p_body:input.get("body"),p_category:input.get("category"),p_publish:input.has("publish")});
   if(error||!data){message("تعذر حفظ المقال.");return;}
   if(!id)form.reset();
   message("تم الحفظ");reload(n=>n+1);
 }
 function editor(a?:Article){
   return <form onSubmit={e=>submit(e,a?.id)} className="grid gap-2">
     <label>عنوان المقال<input className="field" name="title" defaultValue={a?.title} minLength={3} maxLength={120} required/></label>
     <label>القسم<select className="field" name="category" defaultValue={a?.category}>{Object.entries(categories).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label>
     <label>المحتوى<textarea className="field" name="body" defaultValue={a?.body} minLength={5} maxLength={6000} required/></label>
     <label><input type="checkbox" name="publish" defaultChecked={a?.published}/> نشر للطلاب</label>
     <button className="min-h-11 underline">حفظ المقال</button>
   </form>;
 }
 const words=query.trim().toLowerCase().split(/\s+/).filter(w=>w.length>1);
 const articles=admin?rows:rows.filter(a=>a.published&&(!category||a.category===category)&&
 (!words.length||words.some(w=>(a.title+" "+a.body).toLowerCase().includes(w))));
 if(!admin&&!articles.length&&!notice)return null;
 return <section className="soft-card space-y-2 p-3">
   <h2 className="font-bold">{admin?"إدارة مقالات الدعم":"مقالات مقترحة"}</h2>
   {admin&&<details><summary>إضافة مقال</summary>{editor()}</details>}
   {articles.map(a=><details key={a.id}><summary className="cursor-pointer break-words">{a.title}{admin&&!a.published?" · مسودة":""}</summary>
     {admin?editor(a):<p className="whitespace-pre-wrap break-words">{a.body}</p>}</details>)}
   <p role="status">{notice}</p>
 </section>;
}

export function TicketActions({ticket,refresh}:{ticket:string;refresh:()=>void}){
 const [state,setState]=useState<{department:string;eligible:boolean;withdrawn:boolean;closed:boolean}>();
 const [notice,setNotice]=useState("");
 useEffect(()=>{
   let active=true;
   void Promise.resolve(createClient().rpc("student_ticket_state",{p_ticket:ticket})).then(({data})=>{
     if(active&&data?.department)setState(data);
   });
   return ()=>{active=false;};
 },[ticket]);
 if(!state)return null;
 return <div className="p-2 text-sm">
   {state.department==="technical"?"الدعم الفني":"خدمة العملاء"} {state.withdrawn?"· مسحوب":state.closed?"· مغلق":""}
   {state.eligible&&<button className="mx-3 min-h-11 underline" onClick={async()=>{
     if(!window.confirm("سحب الطلب قبل بدء المراجعة؟"))return;
     const {data}=await createClient().rpc("withdraw_student_ticket",{p_ticket:ticket});
     setNotice(data===true?"تم سحب الطلب":"الطلب غير متاح للسحب");
     setState({...state,eligible:false,withdrawn:data===true});
     refresh();
   }}>سحب الطلب</button>}
   <span role="status">{notice}</span>
 </div>;
}
