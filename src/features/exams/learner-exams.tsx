import {ReviewForm} from "./review-form";
import {ReviewQueue} from "./review-queue";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { activeLinkedStudentIds } from "@/features/attendance/guardian-learner-scope";
import { beginExam } from "./actions";
import { canManageExams, examDestination } from "./access";

function date(value: string) {
  return new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(value));
}

export default async function ExamsPage({ searchParams }: { searchParams: Promise<{ error?: string; student?: string | string[] }> }) {
  const [account, client, { error, student: selected }] = await Promise.all([getAccount(), sessionClient(), searchParams]);
  if (!account || !client) redirect("/login?next=%2Fexams");
  const destination = examDestination(account.roles);
  if (!destination && account.roles.includes("teacher")) redirect("/teacher/assignments");
  if (!destination) redirect("/?message=denied");
  if (destination === "/exam-management") redirect(destination);
  const student = account.roles.includes("student");
  const results = student || account.roles.includes("parent");
  const selection = !student && results && selected !== undefined
    ? await activeLinkedStudentIds(client, account.user.id, selected) : null;
  const invalid = selection !== null && !selection.ids.length;
  const scores=results&&!invalid?await client.rpc("published_exam_scores",{p_student:selection?.ids[0]??null}):null;
  const [available, history, published, ongoing] = await Promise.all([
    student ? client.rpc("exam_available") : null,
    student ? client.rpc("exam_attempt_history") : null,
    selection ? invalid ? null : client.rpc("selected_exam_results", { p_student: selection.ids[0] })
      : results ? client.rpc("exam_results") : null,
    selection && !invalid ? client.rpc("guardian_exam_in_progress",{p_student:selection.ids[0]}) : null,
  ]);
  return <main id="main-content" className="dashboard-width space-y-5 py-5" dir="rtl">
    <h1 className="text-2xl font-bold">الاختبارات والنتائج</h1>
    {ongoing?.data===true && <p role="status">الطالب يؤدي اختبارًا الآن.</p>}
    {invalid && <p role="alert">{selection?.error ? "تعذّر التحقق من ارتباط الطالب." : "الطالب المحدد غير متاح."}</p>}
    {selection && !invalid && <p>النتائج المنشورة للطالب المحدد فقط.</p>}
    {!student && results && !selection && <p>النتائج المنشورة لجميع الطلاب المرتبطين بحسابك.</p>}
    {(error || ongoing?.error || available?.error || history?.error || published?.error) && <p role="alert">تعذّر الوصول إلى بيانات الاختبار. تحقق من الأهلية والموعد ثم حاول مجددًا.</p>}
    {canManageExams(account.roles) &&
      <Link className="inline-flex min-h-11 items-center text-primary underline" href="/exam-management">إدارة الاختبارات والتقارير</Link>}
    {student && <section className="soft-card space-y-3 p-4">
      <h2 className="font-bold">الاختبارات المتاحة</h2>
      {!available?.error && !available?.data?.length && <p>لا توجد اختبارات متاحة.</p>}
      {available?.data?.map((exam: { id: string; title: string; instructions: string; opens_at: string; closes_at: string; duration_seconds: number; can_start: boolean }) => <article className="space-y-2 border-b pb-3" key={exam.id}>
        <h3 className="font-semibold">{exam.title}</h3>
        <p className="whitespace-pre-wrap">{exam.instructions}</p>
        <p>{date(exam.opens_at)} — {date(exam.closes_at)} · {Math.ceil(exam.duration_seconds / 60)} دقيقة</p>
        <form action={beginExam}>
          <input type="hidden" name="exam" value={exam.id} />
          <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground" disabled={!exam.can_start}>بدء الاختبار أو استئنافه</button>
        </form>
      </article>)}
    </section>}
    {student&&<ReviewQueue role="student"/>}
    {student && <section className="soft-card space-y-3 p-4">
      <h2 className="font-bold">سجل المحاولات</h2>
      {!history?.error && !history?.data?.length && <p>لا توجد محاولات بعد.</p>}
      <ul>{history?.data?.map((attempt: { id: string; title: string; submitted_at: string | null; deadline: string }) => <li key={attempt.id} className="py-2">
        {attempt.submitted_at ? <><span>{attempt.title} · تم التسليم</span>{!published?.data?.some((r:{attempt:string})=>r.attempt===attempt.id)&&<ReviewForm mode="retry" id={attempt.id}/>}</> :
          <Link className="inline-flex min-h-11 items-center text-primary underline" href={`/exams/${attempt.id}`}>{attempt.title} · استئناف</Link>}
      </li>)}</ul>
    </section>}
    {results && !invalid && <section className="soft-card space-y-3 p-4">
      {Array.isArray(scores?.data)&&scores.data.map((r:{id:string;title:string;student_name:string;score:number;maximum:number;grading_policy:string},i:number)=>
        <p key={r.id+i}>{r.title} · {r.student_name} · {r.grading_policy==="average"?"المتوسط":r.grading_policy==="last"?"آخر محاولة":"الأعلى"} من المحاولات المعلنة · {r.score} / {r.maximum}</p>)}
      <h2 className="font-bold">النتائج المنشورة</h2>
      {!published?.error && !published?.data?.length && <p>لا توجد نتائج منشورة.</p>}
      {published?.data?.map((result: { attempt: string; title: string; student_name: string; score: number; maximum: number; passed: boolean; effective: boolean; details: { ordinal: number; points: number; maximum: number; feedback?: string; answer?: string }[] }) => <article key={result.attempt} className="space-y-2 border-b py-3">
        <h3 className="font-semibold">{result.title} · {result.student_name}{result.effective && " · النتيجة المحتسبة"}</h3>
        <p>{result.score} / {result.maximum} · {Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(result.score * 100 / result.maximum)}٪ · {result.passed ? "ناجح" : "لم يجتز"}</p>
        {student&&<ReviewForm mode="grade" id={result.attempt} ordinals={result.details.map(i=>i.ordinal)}/>}
        <ul>{result.details.map((item) => <li key={item.ordinal}>السؤال {item.ordinal} · {item.points}/{item.maximum}{item.feedback && <p className="whitespace-pre-wrap">{item.feedback}</p>}{item.answer && <p>الإجابة الصحيحة: {item.answer}</p>}</li>)}</ul>
      </article>)}
    </section>}
  </main>;
}
