import { canTeachGrade, type SubjectScope } from "@/features/structure/subject-catalog";
import {ownerClient,sessionClient} from "@/lib/supabase/server";
import {readTeacherSessionAccount} from "./teacher-session";
import {IntakeForm} from "./intake-form";
import {correctionState} from "./correction-data";
import {targetId} from "./correction-model";
import {DocumentField} from "./document-field";
import {EvidenceList} from "./evidence-list";
import {Completion} from "./completion";
import {outstanding,type Onboarding} from "./onboarding";
import {extraFields} from "./intake-values";

const documents={card:"صورة بطاقة الهوية",degree:"شهادة المؤهل",experienceProof:"شهادات الخبرة",training:"شهادات الدورات"};
export async function IdentityRequests({selected,state:known}:{selected?:string;state?:Onboarding}={}){
  const db=await sessionClient(),owner=ownerClient();
  if(!db||!owner)return null;
  const account=await readTeacherSessionAccount(db,true);
  if(!account)return null;
  const rows=await owner.from("teacher_intake_records").select("reference").eq("actor",account.user.id).eq("kind","application");
  const refs=rows.data?.map(r=>r.reference)??[];
  if(!refs.length)return null;
  const apps=await owner.from("teacher_applications").select("id,subjects(name)").in("id",refs).eq("status","accepted").is("teacher_user_id",null);
  if(!apps.data?.length)return null;
  const records=await owner.from("teacher_intake_records").select("reference,kind,created_at,details").in("reference",apps.data.map(a=>a.id)).in("kind",["identity","review","verified","application"]);
  return Promise.all(apps.data.map(async app=>{
    const result=selected===app.id&&known?{data:known}:await db.rpc("teacher_onboarding_state",{ref:app.id});
    const state:Onboarding|undefined=result.data?.files?result.data:undefined;
    const data=records.data?.filter(r=>r.reference===app.id);
    const values=(await correctionState(app.id))?.values;
    const extra=data?.find(r=>r.kind==="application")?.details;
    const subject=Array.isArray(app.subjects)?app.subjects[0]:app.subjects;
    const groups=[
     {title:"البيانات الشخصية والهوية",keys:["photo","card"],info:[values?.fullName,values?.birth,values?.phone,values?.official]},
     {title:"المؤهل الأكاديمي والتخصص",keys:["degree"],info:[values?.university,values?.college,values?.qualification,values?.department,extra?.graduation,subject?.name]},
     {title:"الخبرة التدريسية",keys:["cv","experienceProof"],info:[values?.experience!=null?values.experience+" سنوات":null,extra?.employment]},
     {title:"التدريب والشهادات الإضافية",keys:["training"],info:[]}
    ];
    const review=data?.find(r=>r.kind==="review");
    return <section key={app.id} className="soft-card my-4 grid min-w-0 gap-3 p-4">
      <h2 className="text-lg font-bold">القبول المبدئي · {subject?.name}</h2>
      {!state?<p role="alert">تعذر تحميل سجل المستندات.</p>:groups.map(group=>
       group.keys.some(k=>state.files[k])&&<section className="grid min-w-0 gap-2" key={group.title}>
        <h3 className="font-bold">{group.title}</h3><p className="break-words">{group.info.filter(Boolean).join(" · ")}</p>
        <EvidenceList id={app.id} state={state} items={group.keys}/>
       </section>)}
      {(!!review&&data?.some(r=>r.kind==="identity")||!review)&&<Completion id={app.id} sent={!!data?.some(r=>r.kind==="identity")}/>}
      {data?.some(r=>r.kind==="identity")?<p role="status">{outstanding(state).length?"راجع نتائج المستندات أعلاه.":data.some(r=>r.kind==="verified")?"تم التوثيق. في انتظار تفعيل الحساب.":"تم استلام مستنداتك. في انتظار القبول النهائي من الإدارة."}</p>:
      !review?<p>في انتظار إتاحة اتفاقية التعاون من الإدارة.</p>:
      <IntakeForm id={app.id} kind="identity" label="إرسال المستندات للمراجعة">
        <Completion id={app.id} editable/>
        <p>صور JPEG أو PNG أو ملفات PDF، بحد إجمالي ٥ ميجابايت.</p>
        {groups.map(group=><fieldset className="grid min-w-0 gap-3 rounded-xl bg-slate-50 p-3" key={group.title}>
         <legend className="font-bold">{group.title}</legend>
         <p className="break-words">{group.info.filter(Boolean).join(" · ")}</p>
         {group.keys.includes("card")&&<label id={targetId(app.id,"uploadofficial")}>الاسم الرباعي الرسمي<input className="field" name="official" autoComplete="off" maxLength={160} required/></label>}
         {group.keys.map(key=>!state?.files[key]&&Object.hasOwn(documents,key)&&<div key={key} id={targetId(app.id,"upload"+key)}>
          <DocumentField name={key} label={documents[key as keyof typeof documents]} required={["card","degree"].includes(key)}/>
         </div>)}
        </fieldset>)}
        <h3 className="font-bold">اتفاقية التعاون</h3>
        <p className="whitespace-pre-wrap break-words">{review.details.agreement}</p>
        <input type="hidden" name="version" value={review.created_at}/>
        <label id={targetId(app.id,"uploadagree")}><input type="checkbox" name="agree" value="yes" required/> أوافق على اتفاقية التعاون و<a href="/terms" target="_blank" className="underline">الشروط</a> و<a href="/privacy" target="_blank" className="underline">سياسة الخصوصية</a></label>
      </IntakeForm>}
    </section>;
  }));
}

export function Evidence({kind,id,item,label}:{kind:string;id:string;item:string;label:string}){
  return <a download className="inline-flex min-h-11 items-center px-2 underline" href={"/api/teacher-evidence?"+new URLSearchParams({kind,id,item})}>{label}</a>;
}

type RecordRow={reference:string;kind:string;details:Record<string,string>;created_at:string};
export function IntakeSummary({step,state,closed,records,id,accepted,labels,subject,requested,applicant}:{step:number;state?:Onboarding;closed:boolean;subject?:SubjectScope;requested:string[];applicant:boolean;records:RecordRow[];id:string;accepted:boolean;labels:Map<string,string>}){
  const details=records.find(r=>r.kind==="application")?.details;
  if(!details)return null;
  const review=records.find(r=>r.kind==="review"),identity=records.find(r=>r.kind==="identity"),verified=records.find(r=>r.kind==="verified");
  const eligible = requested.filter(grade=>subject && canTeachGrade(subject,grade));
  const excluded = requested.filter(grade=>!eligible.includes(grade));
  const additional=details.additional as unknown as {subject:string;grades:string[]}[];
  return <section className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm [&:not(:has(>_:not(:empty)))]:hidden">
    <div className="grid grid-cols-2 gap-3 empty:hidden sm:grid-cols-3">{Object.entries(extraFields).map(([key,label])=>((step===1)===["country","city","birth","gender"].includes(key))&&step<=2&&details[key]&&<p key={key}><span className="block text-xs text-slate-500">{label}</span><strong className="font-semibold">{details[key]}</strong></p>)}</div>
    {step===2&&Array.isArray(details.availability)&&details.availability.length>0&&<p>{details.availability.join("، ")}</p>}
    {step===3&&additional?.map(row=><p key={row.subject}>تخصص إضافي مطلوب · {labels.get(row.subject)} · {row.grades.map(id=>labels.get(id)).join("، ")} · يحتاج اعتمادًا مستقلًا</p>)}
    {step<=3&&state&&<EvidenceList id={id} state={state} admin closed={closed} summary={step===3} items={step===1?["card","photo"]:step===2?["degree","cv","training","experienceProof"]:undefined}/>}
    {step===3&&state&&<p>تُراجَع الهوية ضمن البيانات الشخصية، وشهادة المؤهل ضمن البيانات الأكاديمية. لا يلزم رفعها مرة أخرى.</p>}
    {step===3&&!state&&<div>{["photo","cv"].map(key=>details[key]&&<Evidence key={key} kind="application" id={id} item={key} label={key==="photo"?"الصورة":"السيرة الذاتية"}/>)}</div>}
    {step===4&&review&&<p className="whitespace-pre-wrap">{review.details.agreement}</p>}
    {step===4&&review&&<p>تقييم المقابلة · {review.details.interview}</p>}
    {step===4&&accepted&&!review&&<IntakeForm id={id} kind="review" label="إتاحة الاتفاقية وطلب المستندات">
      <label>تقييم المقابلة الداخلي<textarea name="interview" className="field" required maxLength={1500}/></label>
      <label>نص اتفاقية التعاون المعتمد<textarea name="agreement" className="field" required maxLength={8000}/></label>
    </IntakeForm>}
    {step===4&&review&&!identity&&<p>في انتظار مستندات المتقدم وموافقته.</p>}
    {(step===3||step===4)&&identity&&<div><p>{identity.details.name} · وافق على الاتفاقية في {new Date(identity.created_at).toLocaleString("ar-EG",{timeZone:"Africa/Cairo"})}</p>
      {step===3&&!identity.details.formVersion&&<Evidence kind="identity" id={id} item="national" label="الرقم القومي"/>}
      {step===3&&!state&&Object.entries(documents).map(([key,label])=>identity.details[key]&&<Evidence key={key} kind="identity" id={id} item={key} label={label}/>)}
    </div>}
    {step===5&&verified&&<p>تم توثيق الهوية · بدء التعاون {verified.details.start}</p>}
    {step===5&&identity&&accepted&&(state?.approved?.length!==5?<p>يلزم اعتماد المراحل الخمس قبل التفعيل.</p>:outstanding(state).length?<p>راجع نتائج المستندات قبل التفعيل.</p>:!applicant
      ? <p>هذا الطلب مرتبط بحساب آخر. يلزم مراجعة نوع الحساب قبل التفعيل.</p>
      : !eligible.length ? <p>لا توجد صفوف مطابقة للطلب حاليًا. راجع ربط المادة بالصفوف قبل التفعيل.</p>
      : <IntakeForm id={id} kind="verified" label={verified?"تفعيل حساب المدرس":"اعتماد التوثيق وتفعيل الحساب"}>
        {eligible.map(grade=><input key={grade} type="hidden" name="grade" value={grade}/>)}
        {excluded.length>0&&<>
          <input type="hidden" name="restricted" value="yes"/>
          <p>صفوف غير متاحة للمادة حاليًا · {excluded.map(g=>labels.get(g)??g).join("، ")}</p>
          <label><input type="checkbox" name="confirmScope" required value="yes"/> أوافق على التفعيل للصفوف التالية فقط · {eligible.map(g=>labels.get(g)??g).join("، ")}</label>
        </>}
        {verified?<input type="hidden" name="start" value={verified.details.start}/>:
          <label>تاريخ بدء التعاون<input type="date" name="start" required className="field"/></label>}
        <label><input type="checkbox" name="checked" required value="yes"/> تحققت من الهوية والمستندات والاتفاقية</label>
      </IntakeForm>)}
  </section>;
}
