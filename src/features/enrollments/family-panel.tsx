import { sessionClient } from "@/lib/supabase/server";
import { FamilyLinks } from "./family-links";

export async function FamilyPanel({role}:{role:"student"|"parent"|"admin"}) {
  const db=await sessionClient();
  const result=await db?.rpc("family_requests");
  if(!db||result?.error || !Array.isArray(result?.data?.requests) || !Array.isArray(result?.data?.links)){
    return <p role="alert">تعذر تحميل روابط الأسرة. أعد المحاولة لاحقًا.</p>;
  }
  if(role==="student") return <FamilyLinks role={role} data={result.data}/>;
  const details = await db.rpc("family_intake_details");
  const evidence = await db.rpc("family_evidence_history");
  const approvals = await db.rpc("cleared_family_requests");
  const queue = role==="admin" ? await db.rpc("pending_family_intakes") : null;
  const family = {...result.data, requests:[...(queue?.data ?? []),...result.data.requests]};
  const links = <>
    {(evidence.error || approvals.error || details.error || queue?.error) && <p role="alert">تعذر تحميل تفاصيل طلبات الربط المباشر.</p>}
    <FamilyLinks evidence={evidence.data ?? []} role={role} data={family} intake={(details.data ?? []).map((row:{request:string;contact:string;relation:string;new_student:boolean})=>({...row,cleared:approvals.data?.some((entry:{request:string})=>entry.request===row.request)===true}))}/>
  </>;
  if(role==="parent") return links;
  const overlaps = await db.rpc("teacher_family_overlaps");
  return <>
    {overlaps.error ? <p role="alert">تعذّر التحقق من المجموعات التي يدرّس فيها ولي الأمر لابنه.</p> :
      !!overlaps.data?.length && <section className="soft-card space-y-2 p-4">
        <h2 className="font-bold">مراجعة حضور ودرجات أبناء المدرسين</h2>
        <p>ولي الأمر هو مدرس المجموعة أيضًا. راجع سجلات الحضور والدرجات لهذه الحالات.</p>
        <ul>{overlaps.data.map((row:{teacher_name:string;student_name:string;group_name:string},i:number)=>
          <li key={i}>{row.teacher_name} · الطالب {row.student_name} · المجموعة {row.group_name}</li>)}</ul>
      </section>}
    {links}
  </>;
}
