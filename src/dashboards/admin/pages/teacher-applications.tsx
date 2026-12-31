import {linkedProfiles} from "@/features/teachers/profile-status-data";
import {reviewProgress} from "@/features/teachers/profile-status";
import {CorrectionPanel} from "@/features/teachers/correction-panel";
import {correctionOptions} from "@/features/teachers/correction-data";
import {openTargets,type ReviewState} from "@/features/teachers/correction-model";
import {subjectFields} from "@/features/structure/subject-catalog";
import {outstanding,type Onboarding} from "@/features/teachers/onboarding";
import {IntakeSummary} from "@/features/teachers/intake-panels";
import {ReviewSteps,type ReviewEvent} from "@/features/teachers/review-steps";
import {directoryPage,type DirectoryQuery} from "@/features/auth/admin-directory";
import {AdminDataTable} from "../components/admin-data-table";
import Link from "next/link";
import {TeacherApplicationTime} from "@/features/teachers/teacher-application-time";
import {redirect} from "next/navigation";
import {getAccount,ownerClient,sessionClient} from "@/lib/supabase/server";

export async function TeacherApplications({searchParams}:{searchParams:Promise<DirectoryQuery & {status?:string}>}){
 const db=await sessionClient(),client=ownerClient();
 if(!client||!db||!(await getAccount())?.roles.includes("admin"))redirect("/account");
 const query=await searchParams;
 const {rows,...data}=await directoryPage("applications",query);
 const ids=rows.map(row=>row.id);
 const [apps,records,subjects,grades]=await Promise.all([
  ids.length?client.from("teacher_applications").select("id,subject_id,details,teacher_user_id,requester_id,status").in("id",ids):null,
  ids.length?client.from("teacher_intake_records").select("kind,reference,details,created_at,actor").in("reference",ids).in("kind",["application","identity","verified","review"]):null,
  client.from("subjects").select(subjectFields),client.from("grades").select("id,name")
 ]);
 const profiles=await linkedProfiles(apps?.data?.flatMap(a=>a.teacher_user_id?[a.teacher_user_id]:[])??[]);
 const targets=new Map<string,ReviewState>();
 const options=correctionOptions(subjects.data??[],grades.data??[]);
 const states=new Map<string,Onboarding>();
 for(let index=0;index<ids.length;index+=6)await Promise.all(ids.slice(index,index+6).map(async ref=>{
  const result=await db.rpc("teacher_stage_state",{ref});
  const scope=result.data?.scope;
  if(result.error||!result.data?.revision)data.error=true;
  const app=apps?.data?.find(a=>a.id===ref);
  if(app&&result.data?.application)Object.assign(app,result.data.application);
  if(records?.data&&result.data?.records)records.data=[...records.data.filter(r=>r.reference!==ref),...result.data.records];
  if(scope)targets.set(ref,scope);
  if(result.data?.files){
   const {files,events,answers,steps,notifications,revision,approved,activated}=result.data;
   states.set(ref,{files,events,answers,steps,notifications,revision,approved,activated});
  }
 }));
 const events:ReviewEvent[]=[];
 if(ids.length)for(let start=0;;start+=500){
  const result=await db.rpc("admin_review_history",{p_ids:ids}).order("event_id",{ascending:false}).range(start,start+499);
  if(result.error||!result.data){data.error=true;break}
  events.push(...result.data);
  if(result.data.length<500)break;
 }
 data.error||=!!(apps?.error||records?.error||subjects.error||grades.error);
 const labels=new Map<string,string>([...(subjects.data??[]),...(grades.data??[])].map(item=>[item.id,item.name]));
 const entries=rows.map(row=>{
  const app=apps?.data?.find(a=>a.id===row.id);
  if(!app||app.status!==row.state){data.error=true;return {...row,details:null}}
  const intake=records?.data?.filter(r=>r.reference===row.id)??[];
  const has=(kind:string)=>intake.some(r=>r.kind===kind);
  const accepted=row.state==="accepted"&&!app.teacher_user_id;
  const history=events.filter(e=>e.application===row.id);
  const linked=profiles.get(app.teacher_user_id);
  const {count:approved}=reviewProgress(history,states.get(row.id)?.approved);
  const details=app.details??{};
  const requested:string[]=Array.isArray(details.grades)?details.grades:[];
  const badge=row.state==="pending"?"طلب جديد":row.state!=="accepted"?undefined:app.teacher_user_id?"الحساب مفعّل":has("verified")?"تم التوثيق · بانتظار التفعيل":has("identity")?"المستندات قيد المراجعة":"قبول مبدئي";
  const state=states.get(row.id);
  const scope=targets.get(row.id);
  const changes=scope?openTargets(scope):[];
  const updated=[row.registered,scope?.history[0]?.recorded_at,history[0]?.recorded_at,state?.events[0]?.date,...intake.map(r=>r.created_at)].filter(Boolean).sort().at(-1);
  const missing=outstanding(state);
  const stage=!has("application")?"طلب سابق":!has("review")?"بانتظار الاتفاقية":!has("identity")?"ينتظر الاسم والهوية والمؤهل والموافقة":missing.length?"مستندات تحتاج مراجعة":"الملف مكتمل · بانتظار القرار";
  const progress="مراحل معتمدة · "+(changes.length?"تعديلات مفتوحة "+changes.length+" · ":"")+(accepted?stage+" · "+new Date(updated).toLocaleDateString("ar-EG")+" · ":"")+approved+" / 5"+(history.length?" · "+(history[0].reviewer_name||history[0].reviewer):"");
  return {...row,badge,complete:linked?.complete,progress,details:<ReviewSteps state={state} scope={scope} extended={has("application")} linked={linked} blocked={!!(changes.length||missing.length)} id={row.id} events={history} pending={row.state==="pending"}
   closed={row.state==="rejected"||!!app.teacher_user_id} agreement={accepted&&(!has("application")||has("identity"))}
   canRequest={!!app.requester_id||has("application")}
   history={<>{intake.map(r=><div key={r.kind}>{({application:"التقديم",review:"إتاحة الاتفاقية",identity:"استلام المستندات",verified:"التوثيق"} as Record<string,string>)[r.kind]} · <bdi>{r.actor}</bdi> · <time dateTime={r.created_at}>{new Date(r.created_at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</time></div>)}</>}
   panels={[1,2,3,4,5].map(step=><div key={step} className="grid gap-2">
    {step===1&&<><TeacherApplicationTime createdAt={row.registered}/><h4 className="font-bold">بيانات التواصل</h4><bdi>{row.email} · {scope?.values.phone??row.phone}</bdi><p>{details.governorate}</p></>}
    {step===3&&<>
     <h4 className="font-bold">التخصص والمراحل والصفوف</h4><p>{options.subjects.find(s=>s.id===app.subject_id)?.name??row.subject} · {row.stages} · {requested.map(g=>labels.get(g)??g).join("، ")}</p>
    </>}
    {step===2&&<>
     <h4 className="font-bold">المؤهلات والخبرة والملف التعليمي</h4><p>{details.qualification} · {details.experience??"—"} سنوات خبرة</p>
     <p className="whitespace-pre-line">{details.bio}</p><p className="whitespace-pre-line">{details.approach}</p>
     {typeof details.video==="string"&&details.video.startsWith("https://")&&<a className="text-primary underline" href={details.video} target="_blank" rel="noopener noreferrer">فيديو الشرح</a>}
    </>}
    {step===3&&<p>{details.qualification} · {has("identity")?"تم استلام المستندات":"لم تُستلم مستندات الهوية بعد"}</p>}
    {step===4&&!app.teacher_user_id&&!has("review")&&!accepted&&<p>إتاحة الاتفاقية بعد القبول المبدئي.</p>}
    {step===5&&<p>{badge??(row.state==="pending"?"بانتظار القبول المبدئي":"لم يُقبل الطلب")}</p>}
    {state?.answers?.filter(a=>history.some(h=>h.step===step&&h.event_id===a.id)).map(a=>
     <p key={a.id} className="whitespace-pre-wrap break-words rounded-xl bg-emerald-50 p-3">استكمال المتقدم · {new Date(a.date).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})} · {a.answer}</p>)}
    {scope&&step<=3&&<CorrectionPanel admin id={row.id} state={scope} step={step} options={options} documents={state} sent={has("identity")}/>}
    {step===5&&changes.length>0?<p role="alert">يلزم حسم التعديلات المفتوحة قبل التفعيل.</p>:<IntakeSummary state={state} closed={row.state==="rejected"||!!app.teacher_user_id} step={step} records={intake} id={row.id} labels={labels} subject={subjects.data?.find(s=>s.id===app.subject_id)}
      requested={requested} applicant={!!details.verified_applicant} accepted={accepted}/>}
    {step===5&&accepted&&!has("application")&&<Link className="text-primary underline" href={"/admin/people?tab=teacher&application="+row.id}>استكمال إنشاء حساب المدرس</Link>}
   </div>)}/>};
 });
 return <section className="min-w-0 space-y-3"><h2 className="text-lg font-bold">طلبات تقديم المدرسين</h2>
  {query.status==="failed"&&<p role="alert">تعذّر حفظ المراجعة.</p>}
  <AdminDataTable tab="applications" data={data} entries={entries}/>
 </section>;
}
