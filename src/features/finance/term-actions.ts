"use server";

import {getAccount,sessionClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";

type Feedback={message:string;quote?:string;request?:string;until?:string;minutes?:number};
export async function termAction(_:Feedback,data:FormData):Promise<Feedback>{
  const account=await getAccount(), db=await sessionClient(true);
  if(!account||!db)return {message:"سجل الدخول مجددًا"};
  const text=(name:string)=>String(data.get(name)??"").trim();
  const action=text("action");
  if(action==="publish"&&account.roles.includes("admin")){
    const items=data.getAll("offer").map((offer,i)=>({
      offer,policy:data.getAll("policy")[i],minimum:data.getAll("minimum")[i],
      path:data.getAll("path")[i]||null,content:data.getAll("content")[i]||null
    }));
    const result=await db.rpc(data.has("upgrade")?"publish_upgradeable_term":"publish_reserved_term",{p_minutes:Number(text("minutes")),p_label:text("label"),p_term:text("term"),p_multi:text("multi"),p_full:text("full"),p_items:items});
    if(!result.data||result.error)return {message:"تعذر النشر. تحقق من التفويض وتوافق المواد والعروض والأسعار."};
    revalidatePath("/account");
    revalidatePath("/student/subscriptions");
    return {message:"تم نشر الباقة"};
  }
  if(!account.roles.includes("student"))return {message:"غير مصرح"};
  const args={p_package:text("package"),p_kind:text("kind"),p_offers:data.getAll("selected")};
  if(action==="accept"){
    let snapshot;
    try {snapshot=JSON.parse(text("quote"));}catch{return {message:"اطلب عرض سعر جديدًا"};}
    const r=await db.rpc("accept_term",{...args,p_request:text("request"),p_quote:snapshot});
    if(r.error?.message==="seat_unavailable")return {message:"اكتملت المقاعد. اختر موعدًا آخر."};
    if(r.error?.message==="schedule_conflict")return {message:"يوجد تعارض بين الحصص. راجع مواعيد المواد."};
    if(r.error?.message==="quote_expired")return {message:"انتهى العرض. أعد حساب السعر."};
    if(r.error||!r.data)return {message:"تعذر إنشاء الحجز. راجع الاشتراكات واطلب سعرًا محدثًا."};
    revalidatePath("/account");
    revalidatePath("/student/subscriptions");
    return {message:"سُجّل الطلب "+r.data+"، وتنتظر البنود استكمال الدفع والاعتماد."};
  }
  const r=await db.rpc("student_term_quote",args);
  if(r.error?.message==="credit_review_required")return {message:"راجع الإدارة للتحقق من المدفوعات المؤهلة للترقية والمبالغ المستردة."};
  if(r.error||!r.data)return {message:"السعر غير متاح. راجع المواد المختارة أو اطلب مراجعة الجدول والسعر من الإدارة."};
  return {request:r.data.request,until:r.data.until,minutes:r.data.minutes,quote:JSON.stringify(r.data.quote),message:"راجع الأسعار قبل تأكيد الحجز"};
}
