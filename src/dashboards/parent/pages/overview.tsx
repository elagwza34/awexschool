import Link from "next/link";
import { getCourseEnrollments, getEnrollmentLearners } from "@/features/catalog/enrollment-actions";
import { sessionClient } from "@/lib/supabase/server";
import { selectGuardianLearner } from "@/dashboards/shared/guardian-context";

const cairo = new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Cairo",year:"numeric",month:"2-digit",day:"2-digit"});
const when = new Intl.DateTimeFormat("ar-EG",{timeZone:"Africa/Cairo",dateStyle:"medium",timeStyle:"short"});

async function Highlights({id,active}:{id:string;active:number|null}){
  const db=await sessionClient();
  if(!db) return <p role="alert">تعذّر تحميل المؤشرات.</p>;
  const [report, attendance, groups]=await Promise.all([
    db.rpc("family_learning_report",{p_student:id}),
    db.from("session_attendance").select("status,teacher_reviewed_at,class_sessions!inner(status)")
      .eq("student_id",id).eq("class_sessions.status","completed").not("teacher_reviewed_at","is",null),
    db.from("group_members").select("group_id,enrolled_at,learning_groups!inner(active)")
      .eq("student_id",id).eq("learning_groups.active",true)
  ]);
  const now=new Date();
  const starts=new Map(groups.data?.map(g=>[g.group_id,new Date(g.enrolled_at).getTime()]));
  const sessions=groups.error?null:!starts.size?[]:(await db.from("class_sessions")
    .select("group_id,title,starts_at,ends_at,status").in("group_id",Array.from(starts.keys()))
    .gte("starts_at",new Date(now.getTime()-86400000).toISOString()).in("status",["scheduled","completed"])
    .order("starts_at")).data?.filter(s=>Date.parse(s.starts_at)>=(starts.get(s.group_id)??Infinity));
  const next=sessions?.find(s=>s.status==="scheduled" && Date.parse(s.ends_at)>now.getTime());
  const today=sessions?.filter(s=>cairo.format(new Date(s.starts_at))===cairo.format(now)).length;
  const pending=report.data?.work?.filter((w:{submitted:string|null})=>!w.submitted).length;
  const scores=report.data?.results?.filter((r:{effective:boolean;maximum:number;score:number|null})=>r.effective && r.maximum>0 && r.score!=null);
  const average=scores?.length?Math.round(scores.reduce((n:number,r:{score:number;maximum:number})=>n+100*r.score/r.maximum,0)/scores.length)+"٪":null;
  const resolved=attendance.data?.filter(a=>["present","late","absent"].includes(a.status));
  const rate=resolved?.length?Math.round(100*resolved.filter(a=>a.status!=="absent").length/resolved.length)+"٪":null;
  return <>
    {(report.error||attendance.error||!sessions||active===null) && <p role="alert">تعذّر تحميل بعض المؤشرات.</p>}
    {pending>0 && <Link className="block text-primary underline" href={"/parent/assignments?student="+id}>تكليفات لم تُسلّم بعد ({pending})</Link>}
    {next && <p className="rounded-xl bg-accent p-3">الحصة الأقرب · {next.title} · {when.format(new Date(next.starts_at))}</p>}
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {Object.entries({"مقررات نشطة":active,"حصص اليوم":today,"حضور السجلات المعتمدة":rate,"تكليفات معلّقة":pending,"متوسط النتائج المعلنة":average}).map(([label,value])=>
        <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="text-xl font-bold">{value??"—"}</dd></div>)}
    </dl>
  </>;
}

export async function ChildrenOverview({requested,compact=false}:{requested?:string|string[];compact?:boolean}){
  const learners=await getEnrollmentLearners();
  if(learners.state!=="ready")return <p role="alert">تعذّر تحميل الأبناء المرتبطين.</p>;
  const selected=selectGuardianLearner(learners.data,requested);
  if(requested!==undefined&&!selected)return <p role="alert">الطالب المحدد غير متاح لهذا الحساب.</p>;
  if(!learners.data.length)return <p className="soft-card p-5">أهلًا بك. لا يوجد أبناء مرتبطون بحسابك حاليًا.</p>;
  const courses=compact?null:await getCourseEnrollments();
  return <>
    {!compact && <form action="/parent" className="flex flex-wrap items-end gap-3">
      <label className="grid min-w-0 gap-1">الطالب<select className="field" name="student" required defaultValue={requested===undefined?"":selected?.student_id}>
        <option disabled value="">كل الأبناء</option>
        {learners.data.map(l=><option key={l.student_id} value={l.student_id}>{l.profiles.display_name}</option>)}
      </select></label>
      <button className="min-h-11 rounded-lg border px-5">عرض</button>
    </form>}
    <div className="grid items-start gap-4 xl:grid-cols-2">
    {(requested!==undefined&&selected?[selected]:learners.data).map(({student_id:id,profiles})=>
      <article key={id} className="soft-card min-w-0 space-y-4 break-words p-5">
        <h2 className="text-xl font-bold">{profiles.display_name}</h2>
        {!compact && <Highlights id={id} active={courses?.state==="ready"?courses.data.filter(e=>e.student_id===id&&e.status==="active").length:null}/>}
        <div className="flex flex-wrap gap-x-4 border-t pt-2">
          {Object.entries({"/parent/courses":"المقررات","/parent/schedule":"الجدول","/parent/progress":"التقارير","/exams":"النتائج"}).map(([path,label])=>
            <Link className="inline-flex min-h-11 items-center font-bold text-primary underline" key={path} href={path+"?student="+id}>{label}</Link>)}
        </div>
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
    <div className="flex flex-wrap gap-5 font-bold text-primary underline">
      <Link href="/finance">الحجز والمدفوعات</Link><Link href="/messages">المحادثات</Link>
    </div>
  </main>;
}
