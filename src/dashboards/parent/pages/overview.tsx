import { ScrollableTabs } from "@/shared/components/ui/scrollable-tabs";
import {TransferTerms} from "@/features/enrollments/transfer-terms";
import {GuardianExams} from "@/features/enrollments/guardian-exams";
import {GuardianActions} from "@/features/enrollments/guardian-actions";
import Link from "next/link";
import { getEnrollmentLearners } from "@/features/catalog/enrollment-actions";
import { sessionClient } from "@/lib/supabase/server";
import { selectGuardianLearner } from "@/dashboards/shared/guardian-context";

const when = new Intl.DateTimeFormat("ar-EG",{timeZone:"Africa/Cairo",dateStyle:"medium",timeStyle:"short"});

async function Actions({student}:{student:string}){
  const db=await sessionClient();
  const [result,exams,sources]=await Promise.all([db?.rpc("guardian_academic_options",{p_student:student}),
    db?.rpc("guardian_exam_petitions",{p_student:student}),db?.rpc("transfer_review_sources",{p_student:student})]);
  if(!result||result.error)return <p role="alert">تعذّر تحميل طلبات الابن.</p>;
  if(!Array.isArray(result.data?.history))return null;
  const year=Number(new Intl.DateTimeFormat("en",{timeZone:"Africa/Cairo",year:"numeric"}).format(new Date()));
  return <><GuardianActions student={student} data={result.data} year={year}/>
    <TransferTerms student={student} sources={Array.isArray(sources?.data)?sources.data:[]}/>
    {exams?.error?<p role="alert">تعذّر تحميل طلبات الامتحانات.</p>:exams?.data?.options&&<GuardianExams student={student} cases={exams.data}/>}</>;
}

async function Highlights({id,rights}:{id:string;rights?:string[]|null}){
  const db=await sessionClient();
  if(!db) return <p role="alert">تعذّر تحميل المؤشرات.</p>;
  const academic=rights==null||rights.includes("academic");
  const marks=rights==null||rights.includes("reports")&&rights.includes("assessments");
  const finance=rights==null||rights.includes("finance");
  if(!academic&&!marks&&!finance)return <p>تتوفر الخدمات حسب صلاحيات هذا الرابط.</p>;
  const [alerts, report, summary]=await Promise.all([
    db.rpc("guardian_home_alerts",{p_student:id}),
    marks?db.rpc("family_learning_report",{p_student:id}):null,
    academic?db.rpc("guardian_day_summary",{p_student:id}):null,
  ]);
  const {next,today,active,rate:percent}=summary?.data??{};
  const rate=percent==null||(rights!=null&&!rights.includes("attendance"))?null:percent+"٪";
  const pending=report?.data?.work?.filter((w:{submitted:string|null})=>!w.submitted).length;
  const scores=report?.data?.results?.filter((r:{effective:boolean;maximum:number;score:number|null})=>r.effective && r.maximum>0 && r.score!=null);
  const average=scores?.length?Math.round(scores.reduce((n:number,r:{score:number;maximum:number})=>n+100*r.score/r.maximum,0)/scores.length)+"٪":null;
  return <>
    {(alerts.error||report?.error||summary?.error||(academic&&!summary?.data)||(marks&&!report?.data)) && <p role="alert">تعذّر تحميل بعض المؤشرات.</p>}
    {finance&&alerts.data?.balance===true&&<Link className="block text-primary underline" href={"/finance?tab=orders&student="+id}>يوجد رصيد مطلوب سداده</Link>}
    {academic&&alerts.data?.recommendation===true&&<Link className="block text-primary underline" href={"/parent/remedial-classes?student="+id}>توصية تقوية جديدة</Link>}
    {pending>0 && <Link className="block text-primary underline" href={"/parent/assignments?student="+id}>تكليفات لم تُسلّم بعد ({pending})</Link>}
    {academic&&next && <p className="rounded-xl bg-accent p-3">الحصة الأقرب · {next.title} · {when.format(new Date(next.starts_at))}</p>}
    {(academic||marks)&&<dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {Object.entries({"مقررات نشطة":active,"حصص اليوم":today,"حضور السجلات المعتمدة":rate,"تكليفات معلّقة":pending,"متوسط النتائج المعلنة":average}).map(([label,value])=>
        <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-xl font-bold">{value??"—"}</dd></div>)}
    </dl>}
  </>;
}

export async function ChildrenOverview({requested,compact=false}:{requested?:string|string[];compact?:boolean}){
  const learners=await getEnrollmentLearners();
  if(learners.state!=="ready")return <p role="alert">تعذّر تحميل الأبناء المرتبطين.</p>;
  const selected=selectGuardianLearner(learners.data,requested);
  if(requested!==undefined&&!selected)return <p role="alert">الطالب المحدد غير متاح لهذا الحساب.</p>;
  if(!learners.data.length){
    const state=compact?null:await (await sessionClient())?.rpc("family_requests");
    const pending=Array.isArray(state?.data?.requests)&&state.data.requests.some(
      (request:{closed:string|null;removing:boolean})=>request.closed===null&&!request.removing);
    return <section className="soft-card p-5">
      <p>أهلًا بك. لا يوجد أبناء مرتبطون بحسابك حاليًا.</p>
      {pending&&<Link href="/parent/children#family" className="block underline">طلب الربط قيد المراجعة</Link>}
      {state?.error&&<p role="alert">تعذّر التحقق من حالة طلب الربط.</p>}
    </section>;
  }
  return <>
    {!compact && <form action="/parent" className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 gap-1">الطالب<select className="field" name="student" required defaultValue={requested===undefined?"":selected?.student_id}>
        <option disabled value="">كل الأبناء</option>
        {learners.data.map(l=><option key={l.student_id} value={l.student_id}>{l.profiles.display_name}</option>)}
      </select></label>
      <button className="min-h-11 rounded-lg border px-5">عرض</button>
    </form>}
    <div className="grid items-start gap-4 xl:grid-cols-2">
    {(requested!==undefined&&selected?[selected]:learners.data).map(({student_id:id,profiles,guardian_access:rights})=>
      <article key={id} aria-labelledby={"learner-"+id} className="soft-card min-w-0 space-y-4 break-words p-5">
        <h2 id={"learner-"+id} className="text-xl font-bold"><bdi>{profiles.display_name}</bdi></h2>
        {compact&&(rights==null||rights.includes("requests"))&&<Actions student={id}/>}
        {!compact && <Highlights id={id} rights={rights}/>}
        <ScrollableTabs aria-label={"روابط " + profiles.display_name} className="gap-x-4 border-t pt-2">
          {Object.entries({"/parent/courses":"المقررات","/parent/attendance":"الحضور","/parent/schedule":"الجدول","/parent/progress":"التقارير","/exams":"النتائج"}).filter(([path])=>rights==null||rights.includes(path==="/parent/attendance"?"attendance":path==="/exams"?"assessments":path==="/parent/progress"?"reports":"academic")).map(([path,label])=>
            <Link className="inline-flex min-h-11 items-center font-bold text-primary underline" aria-label={label+" · "+profiles.display_name} key={path} href={path+"?student="+id}>{label}</Link>)}
          {!compact&&(rights==null||rights.includes("communication"))&&<Link className="inline-flex min-h-11 items-center font-bold text-primary underline" aria-label={"التواصل مع المدرس · "+profiles.display_name} href={"/messages?student="+id}>التواصل مع المدرس</Link>}
          {!compact&&(rights==null||rights.some(scope=>["finance","booking","payments"].includes(scope)))&&<Link className="inline-flex min-h-11 items-center font-bold text-primary underline" aria-label={"الاشتراكات والمدفوعات · "+profiles.display_name} href={"/finance?tab=orders&student="+id}>الاشتراكات والمدفوعات</Link>}
        </ScrollableTabs>
      </article>)}
  </div></>;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ student?: string | string[] }> }) {
  const requested=(await searchParams).student;
  return <main id="main-content" className="dashboard-width space-y-5 py-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">نظرة عامة</h1>
      <Link href="/parent/children#family" className="rounded-xl bg-primary px-4 py-3 font-bold text-white">إضافة ابن ومتابعة الطلبات</Link>
    </header>
    {requested!==undefined && <Link className="block underline" href="/parent">عرض كل الأبناء</Link>}
    <ChildrenOverview requested={requested}/>

  </main>;
}
