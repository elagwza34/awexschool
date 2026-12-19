import Link from "next/link";
import {GradingOptions} from "./grading-options";
import { sessionClient } from "@/lib/supabase/server";
import { cairoOperationInput } from "@/features/sessions/session-time";
import { manageExam } from "./actions";
import { QuestionEditor } from "./question-editor";

type Entry={id:string;title:string;questions:unknown[]};
type Version={exam:string;version:string;group_id:string;title:string;revision:number;state:string};
type Scope={title:string;group_id:string;course:string};
type Attempt={id:string;student_name:string;submitted_at:string;released:boolean};
type Grade={ordinal:number;maximum:number;awarded:number|null;prompt:string;response:unknown;feedback:string|null};
type Filters={group?:string;bank?:string;version?:string;attempt?:string;status?:string};

export async function TeacherAssessments({query}:{query:Filters}){
  const client=await sessionClient();
  if(!client) return null;
  const [catalog,versions,bank]=await Promise.all([client.rpc("exam_author_scopes"),client.rpc("exam_staff_versions"),client.rpc("exam_bank")]);
  if(!Array.isArray(catalog.data)||!Array.isArray(versions.data)||!Array.isArray(bank.data))
    return <p role="status">تعذر تحميل أدوات إعداد الاختبارات.</p>;
  const scopes:Scope[]=catalog.data.filter((row:Scope)=>row.group_id&&(!query.group||query.group===row.group_id));
  const items:Version[]=versions.data.filter((row:Version)=>scopes.some(s=>s.group_id===row.group_id));
  const selected=items.find(v=>v.version===query.version);
  const copied:Entry|undefined=bank.data.find((b:Entry)=>b.id===query.bank);
  const preview=selected?await client.rpc("exam_staff_preview",{p_version:selected.version}):null;
  const draft=preview?.data?.settings;
  const queue=selected?await client.rpc("exam_grade_queue",{p_version:selected.version}):null;
  const attempts:Attempt[]=Array.isArray(queue?.data)?queue.data.filter((a:Attempt)=>a.submitted_at):[];
  const attempt=attempts.find(a=>a.id===query.attempt);
  const grades=attempt?await client.rpc("exam_grade_view",{p_attempt:attempt.id}):null;
  const root="/teacher/assignments?assess=1&"+(query.group?"group="+query.group+"&":"");
  const fields=<><input type="hidden" name="portal" value="teacher"/><input type="hidden" name="group" value={query.group??""}/>
    <input type="hidden" name="version" value={selected?.version??""}/></>;
  return <section className="soft-card grid gap-4 p-4">
    <h2 className="font-bold">إعداد الاختبارات وتصحيحها</h2>
    {query.status==="saved"&&<p role="status">تم الحفظ. النشر من صلاحيات الإدارة.</p>}
    {query.status==="failed"&&<p role="alert">تعذر الحفظ. راجع الأسئلة والموعد وصلاحية المجموعة.</p>}
    {(preview?.error||queue?.error||grades?.error)&&<p role="alert">تعذر تحميل بيانات النسخة.</p>}
    <details><summary className="cursor-pointer py-2">بنك أسئلتي</summary>
      {bank.data.map((b:Entry)=><Link key={b.id} className="block py-2 underline" href={root+"bank="+b.id}>استخدام {b.title}</Link>)}
      <form action={manageExam} className="grid gap-2">{fields}
        <input type="hidden" name="operation" value="bank"/>
        <label>تصنيف الأسئلة<input className="field" name="category" required maxLength={50}/></label>
        <label>اسم المجموعة في البنك<input name="title" className="field" required maxLength={100}/></label>
        <QuestionEditor id="teacher-bank"/>
        <button className="min-h-11 underline">حفظ في بنكي الخاص</button>
      </form>
    </details>
    {items.map(v=><Link key={v.version} href={root+"version="+v.version} className="underline">
      {v.title} · نسخة {v.revision} · {v.state==="draft"?"مسودة":v.state==="published"?"منشور":"مغلق"}
    </Link>)}
    {selected&&<Link className="underline" href={root}>اختبار مستقل</Link>}
    {!!scopes.length&&(!query.version||draft)&&<details key={(selected?.version??"")+copied?.id} open={!!copied}>
      <summary className="cursor-pointer py-2">{copied?"إعداد اختبار من "+copied.title:draft?"إعداد نسخة من الاختبار":"إنشاء اختبار للمراجعة"}</summary>
      <form action={manageExam} className="grid gap-3 sm:grid-cols-2">{fields}
        <input type="hidden" name="operation" value="save"/>
        {draft&&<input type="hidden" name="exam" value={selected?.exam}/>}
        <label>المجموعة<select name="scope" className="field" required>
          {scopes.filter(s=>!selected||s.group_id===selected.group_id).map(s=><option key={s.group_id} value={s.course+":"+s.group_id}>{s.title}</option>)}
        </select></label>
        <label>العنوان<input name="title" className="field" required defaultValue={draft?.title} maxLength={160}/></label>
        <label>التعليمات<textarea className="field" name="instructions" defaultValue={draft?.instructions}/></label>
        {["opens_at","closes_at"].map((key,i)=><label key={key}>{i?"الإغلاق":"البدء"} بتوقيت القاهرة
          <input type="datetime-local" className="field" required name={key} step="any" defaultValue={cairoOperationInput(draft?.[key]??"")}/>
          <input type="hidden" name={"original_"+key} value={draft?.[key]??""}/>
        </label>)}
        <label>المدة بالدقائق<input className="field" name="duration" type="number" min={1} max={1440} required defaultValue={draft?draft.duration_seconds/60:undefined}/></label>
        <label>عدد المحاولات<input className="field" name="limit" type="number" min={1} required defaultValue={draft?.attempt_limit??1}/></label>
        <GradingOptions current={draft?.grading_policy}/>
        <label>نسبة النجاح<input className="field" name="pass" type="number" min={0} max={100} step="0.01" required defaultValue={draft?.pass_percent}/></label>
        <QuestionEditor id="teacher-questions" initial={copied?.questions??preview?.data?.questions}/>
        <button className="min-h-11 underline">حفظ المسودة لمراجعة الإدارة</button>
      </form>
    </details>}
    {attempts.map(a=><Link className="underline" key={a.id} href={root+"version="+selected?.version+"&attempt="+a.id}>
      تصحيح محاولة {a.student_name} · {a.released?"نتيجة منشورة":"لم تنشر"}
    </Link>)}
    {Array.isArray(grades?.data)&&grades.data.map((g:Grade)=><form key={g.ordinal} action={manageExam} className="grid gap-2 border-t py-3">
      {fields}<input type="hidden" name="operation" value="grade"/>
      <input type="hidden" name="attempt" value={attempt?.id}/><input type="hidden" name="ordinal" value={g.ordinal}/>
      <p>{g.prompt}</p><p>{g.response==null?"دون إجابة":typeof g.response==="string"?g.response:JSON.stringify(g.response)}</p>
      <label>الدرجة من {g.maximum}<input className="field" type="number" min={0} step="0.01" max={g.maximum} required name="points" defaultValue={g.awarded??""}/></label>
      <label>التعليق<textarea className="field" name="feedback" defaultValue={g.feedback??""}/></label>
      <label>سبب التصحيح بعد النشر<input name="reason" className="field" required={attempt?.released}/></label>
      <button className="min-h-11 underline">حفظ الدرجة للمراجعة</button>
    </form>)}
  </section>;
}
