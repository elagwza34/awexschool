import {getAccount,sessionClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";

async function save(form:FormData){
 "use server";
 if(!(await getAccount())?.roles.includes("admin"))redirect("/account");
 const response=await (await sessionClient(true))?.rpc("grading_options",{p_allowed:["highest",...form.getAll("allowed")]});
 revalidatePath("/teacher/assignments");
 redirect("/exam-management?tab=permissions&policy="+(response?.data&&!response.error?"saved":"failed"));
}
export async function GradingOptions({manage=false,current}:{manage?:boolean;current?:string}){
 const options=await (await sessionClient())?.rpc("grading_options");
 if(!Array.isArray(options?.data))return <p role="status">سياسة المحاولات غير متاحة حاليًا.</p>;
 const choices=[["highest","أعلى درجة"],["last","آخر محاولة صالحة"],["average","متوسط المحاولات الصالحة"]];
 if(manage)return <form action={save} className="soft-card grid gap-3 p-4">
 <h2 className="font-bold">سياسات المحاولات المتاحة للمدرسين</h2>
 {choices.map(([value,label])=><label key={value}><input type="checkbox" name="allowed" disabled={value==="highest"} value={value} defaultChecked={options.data.includes(value)}/> {label}</label>)}
 <button className="min-h-11 rounded-lg border">حفظ خيارات المحاولات الجديدة</button></form>;
 return <label>طريقة احتساب النتائج<select className="field" name="grading_policy" defaultValue={current??"highest"}>
 {choices.filter(([v])=>options.data.includes(v)).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>;
}
