import {StatementExport} from "@/shared/components/statement-export";
import Link from "next/link";
import {sessionClient} from "@/lib/supabase/server";
import {OperationForm} from "@/features/teachers/operation-form";
import {ReportExport} from "@/features/teachers/report-export";
import {EvaluationForm} from "./evaluation-form";
import {evaluationStatus,changeLabel,type Comparison} from "./evaluation";

type Row=Comparison&{versions:{version:string;phase:string;state:string;title:string;rubric?:string}[]|null};
type Grade={ordinal:number;prompt:string;response:unknown;maximum:number;awarded:number|null;feedback:string|null};
async function Approval({version}:{version:string}){
 const preview=await (await sessionClient())?.rpc("exam_staff_preview",{p_version:version});
 if(!Array.isArray(preview?.data?.questions)||!preview.data.questions.length)return <p role="alert">تعذر عرض القالب قبل الاعتماد.</p>;
 return <details><summary className="cursor-pointer py-3">مراجعة الأسئلة قبل الاعتماد</summary>
  <p>نسبة النجاح {preview.data.settings.pass_percent}٪ · زمن المحاولة {preview.data.settings.duration_seconds/60} دقيقة</p>
  {preview.data.questions.map((q:{ordinal:number;prompt:string;options:string[];points:number;answer_key:string|number[]|null})=>
    <div key={q.ordinal} className="border-t py-3">
      <p>{q.ordinal} · {q.prompt} · الدرجة {q.points}</p>
      <p>{q.options.join("، ")}</p>
      <p>التصحيح {Array.isArray(q.answer_key)?q.answer_key.map(i=>q.options[i]).join("، "):q.answer_key??"يدوي"}</p>
    </div>)}
  <EvaluationForm task="publish" label="اعتماد التقييم" id={version}/>
 </details>;
}
async function GradeSheet({attempt,admin}:{attempt:string;admin:boolean}){
 const res=await (await sessionClient())?.rpc("exam_grade_view",{p_attempt:attempt});
 if(!Array.isArray(res?.data))return <p role="alert">تعذر استرجاع الإجابات.</p>;
 return <details><summary className="cursor-pointer py-3">عرض الإجابات والتصحيح</summary>
 {res.data.map((g:Grade)=><div key={g.ordinal} className="border-t py-2">
   <p>{g.prompt}</p><p>{g.response==null?"لم يجب":Array.isArray(g.response)?"أرقام الخيارات "+g.response.map(n=>Number(n)+1).join("، "):String(g.response)}</p>
   <p>الدرجة {g.awarded??"لم تُصحح"} من {g.maximum}</p>
   {!admin&&<EvaluationForm id={attempt} task="grade" label="تسجيل الدرجة">
     <input type="hidden" name="ordinal" value={g.ordinal}/>
     <label>الدرجة<input className="field" name="points" type="number" min={0} max={g.maximum} step=".01" defaultValue={g.awarded??""} required/></label>
     <label>ملاحظة للطالب<textarea className="field" name="feedback" defaultValue={g.feedback??""}/></label>
     <label>سبب التعديل<input className="field" name="reason" required={g.awarded!=null}/></label>
   </EvaluationForm>}
 </div>)}</details>;
}

export async function Evaluations({view,student}:{view:"teacher"|"admin"|"family";student?:string}){
 const db=await sessionClient();
 if(!db)return null;
 const res=await db.rpc("remedial_evaluations",{p_view:view,p_student:student??null});
 if(!Array.isArray(res.data))return <p role="status">تعذر تحميل تقييمات التقوية.</p>;
 const rows:(Row & {class_state?:string;operational_end?:string|null})[]=res.data;
 if(!rows.length)return null;
 const teacher=view==="teacher",admin=view==="admin";
 const skills=await db.rpc("remedial_skill_report",{p_view:view,p_student:student??null});
 type Score={cid:string;learner:string;skill:string;initial:number;final:number;maximum:number;difference:number};
 const scores:Score[]=Array.isArray(skills.data)?skills.data:[];
 const plans=new Map(await Promise.all([...new Set(rows.filter(r=>r.versions?.length).map(r=>r.id))].map(async id=>{
   const result=await db.rpc("remedial_skill_map",{p_class:id});
   return [id,Array.isArray(result.data)?result.data as string[]:[]] as const;
 })));
 const bank=teacher?await db.rpc("exam_bank"):null;
 return <section className="soft-card grid min-w-0 gap-4 break-words p-4">
  <h2 className="font-bold">التقييم القبلي والبعدي للتقوية</h2>
  {rows.some(r=>r.student)&&<ReportExport title="مقارنة التقوية" evaluation={{view,student}}/>}
  {rows.map((r,index)=><article key={r.id+(r.student??"")} className="grid min-w-0 gap-2 border-t py-3">
    <h3 className="font-semibold">{r.title} · {r.name??"لا طلاب حاليًا"}</h3>
    {rows.findIndex(x=>x.id===r.id)===index&&<>
      {r.class_state==="active" && <p>{r.operational_end
        ?"انتهت الحصص تشغيليًا · الإغلاق الأكاديمي بانتظار اكتمال النتائج"
        :"الفصل نشط · لم يُعتمد انتهاء الحصص"}</p>}
      {r.class_state==="completed" && <p>اكتمل الإغلاق الأكاديمي</p>}
      {admin && r.class_state==="active" && !r.operational_end &&
        <EvaluationForm task="operations" id={r.id} label="تأكيد انتهاء الحصص دون إغلاق التقييم">
          <label>محضر مراجعة الحصص<textarea className="field" name="reason" required maxLength={500}/></label>
          <p>بعد الاعتماد لن يمكن إضافة حصص أو تسجيل طلاب جدد في هذا الفصل.</p>
        </EvaluationForm>}
      {admin && r.class_state==="active" && r.operational_end &&
        rows.filter(item=>item.id===r.id).every(item=>item.difference!=null) &&
        <EvaluationForm task="academic" id={r.id} label="إغلاق الفصل أكاديميًا بعد اعتماد النتائج"/>}
      {teacher&&!r.versions&&<details><summary className="min-h-11 cursor-pointer py-2">إعداد تقييمين بأسئلة مختلفة ومقياس متكافئ</summary>
        <Link className="underline" href="/teacher/assignments?assess=1">إعداد قالب في بنك الأسئلة</Link>
        {Array.isArray(bank?.data)&&bank.data.length>0&&<EvaluationForm task="prepare" id={r.id} label="إرسال التقييمين للمراجعة">
          {["template","final"].map(name=><label key={name}>{name==="template"?"القالب القبلي":"القالب البعدي"}<select className="field" name={name} required>
            <option value="">اختر نموذجًا</option>
            {bank.data.map((b:{id:string;title:string})=><option key={b.id} value={b.id}>{b.title}</option>)}</select></label>)}
          <label>اشرح تكافؤ المهارات والكفاءات والصعوبة والأوزان ومعايير التصحيح لكل سؤال
            <textarea className="field" name="rubric" required minLength={10} maxLength={2000}/></label>
          <label>المهارات بالترتيب نفسه في النموذجين، سطر لكل سؤال. كرر الاسم نفسه للأسئلة التي تقيس مهارة واحدة.
            <textarea name="skills" className="field" required maxLength={14500}/></label>
          <label>مدة كل محاولة بالدقائق<input className="field" name="minutes" type="number" min={1} max={1440} required/></label>
          <label>نسبة النجاح<input className="field" type="number" name="pass" min={0} max={100} step=".01" required/></label>
          <label>نهاية التقييم القبلي قبل أول حصة بتوقيت القاهرة<input type="datetime-local" className="field" name="before" required/></label>
          <label>نهاية الإتاحة بعد آخر حصة بتوقيت القاهرة<input type="datetime-local" className="field" name="until" required/></label>
        </EvaluationForm>}
      </details>}
      {r.versions?.[0]?.rubric&&<p>مخطط التكافؤ للمراجعة · {r.versions[0].rubric}</p>}
      {!!plans.get(r.id)?.length&&<p>مهارات الأسئلة · {plans.get(r.id)?.map((s,i)=>(i+1)+" "+s).join(" · ")}</p>}
      {r.versions?.map(v=><div key={v.version}>{v.phase==="initial"?"القبلي":"البعدي"} · {v.title} · {v.state==="draft"?"بانتظار الاعتماد":"معتمد"}
        {admin&&v.state==="draft"&&<Approval version={v.version}/>}
      </div>)}
    </>}
    {r.student&&<>
      {(["initial","final"] as const).map(key=>{
        const step=r[key];
        return <div key={key}><p>{key==="initial"?"القبلي":"البعدي"} · {evaluationStatus(step)}</p>
          {step?.submitted&&view!=="family"&&<GradeSheet attempt={step.attempt} admin={admin}/>}
          {step?.graded&&admin&&<EvaluationForm task="release" id={step.attempt} label="اعتماد ونشر آخر تصحيح"/>}
        </div>;
      })}
      <strong>{changeLabel(r)}</strong>
      {(()=>{
        const matched=scores.filter(x=>x.cid===r.id&&x.learner===r.student);
        if(!matched.length)return <p>لا توجد نتيجتان معلنتان بمخطط مهارات قابل للمقارنة.</p>;
        const columns=["الفصل","الطالب","المهارة","القبلي","البعدي","النهاية العظمى","الفرق بالنقاط المئوية"];
        return <div>{matched.map(x=><p key={x.skill}>{x.skill} · قبلي {x.initial} وبعدي {x.final} من {x.maximum} · الفرق {x.difference} نقطة مئوية</p>)}
          <StatementExport title="تقدم المهارات" columns={columns} rows={matched.map(x=>[r.title,r.name??"",x.skill,x.initial,x.final,x.maximum,x.difference].map(String))}/>
        </div>;
      })()}
      {teacher&&<OperationForm student={r.student} resource={r.id}/>}
    </>}
  </article>)}
 </section>;
}
