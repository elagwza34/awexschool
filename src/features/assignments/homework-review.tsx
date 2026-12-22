import {sessionClient} from "@/lib/supabase/server";
import {HomeworkException,type HomeworkCase} from "./homework-exception";

export async function HomeworkReview(){
  const result=await (await sessionClient())?.rpc("homework_exception_list",{p_student:null});
  if(result?.error)return <p role="alert">تعذّر تحميل طلبات تمديد الواجبات.</p>;
  if(!result?.data?.length)return null;
  return <section className="soft-card p-4">
    <h2 className="font-bold">طلبات تمديد الواجبات وإعادة التسليم</h2>
    {result.data.map((row:HomeworkCase)=><HomeworkException key={row.id} review={row}/>)}
  </section>;
}
