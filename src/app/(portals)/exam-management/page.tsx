import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/features/auth/supabase-server";
import { manageExam } from "@/features/exams/actions";
import { QuestionEditor } from "@/features/exams/question-editor";
import { cairoOperationInput } from "@/features/dashboards/session-time";

type Scope = { course: string; group_id: string | null; title: string };
type Version = { exam: string; version: string; title: string; state: string; revision: number };
type Queue = { id: string; student: string; student_name: string; submitted_at: string | null; released: boolean };
type Grade = { ordinal: number; prompt: string; response: unknown; maximum: number; awarded: number | null; feedback: string | null };
type Report = { version: string; title: string; course_title: string; group_name: string | null; eligible_count: number; absent: number; incomplete: number; submitted: number; awaiting_grading: number; failed: number | null; passed: number | null; average_score: number | null; highest_score: number | null };
type Item = { ordinal: number; prompt: string; answered: number; average_points: number | null; maximum: number };
type Bank = { id: string; title: string; questions: unknown[] };
type Preview = { course: string; group_id: string | null; settings: { exam: string; state: string; title: string; instructions: string; opens_at: string; closes_at: string; duration_seconds: number; attempt_limit: number; pass_percent: number }; questions: unknown[] };
const button = "min-h-11 rounded-lg bg-primary px-4 text-primary-foreground";
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const states: Record<string,string> = { draft:"مسودة", published:"منشور", closed:"مغلق", archived:"مؤرشف" };

function Operation({ name, version, attempt }: { name: string; version?: string; attempt?: string }) {
  return <><input type="hidden" name="operation" value={name} />{version && <input type="hidden" name="version" value={version} />}{attempt && <input type="hidden" name="attempt" value={attempt} />}</>;
}

export default async function ExamManagementPage({ searchParams }: { searchParams: Promise<{ version?: string; attempt?: string; bank?: string; status?: string }> }) {
  const [account, client, query] = await Promise.all([getAccount(), sessionClient(), searchParams]);
  if (!account || !client) redirect("/login?next=%2Fexam-management");
  const owner = account.roles.includes("owner");
  const teacher = account.roles.some((role) => role === "teacher" || role === "admin");
  if (!owner && !teacher && !account.roles.includes("manager")) notFound();
  const version = query.version && uuid.test(query.version) ? query.version : undefined;
  const attempt = query.attempt && uuid.test(query.attempt) ? query.attempt : undefined;
  const [scopesResponse, versionsResponse, previewResponse, queueResponse, gradesResponse, reportsResponse, itemsResponse, bankResponse] = await Promise.all([
    teacher ? client.rpc("exam_author_scopes") : null,
    teacher ? client.rpc("exam_staff_versions") : null,
    teacher && version ? client.rpc("exam_staff_preview",{p_version:version}) : null,
    teacher && version ? client.rpc("exam_grade_queue",{p_version:version}) : null,
    teacher && attempt ? client.rpc("exam_grade_view",{p_attempt:attempt}) : null,
    client.rpc("exam_reports"),
    teacher && version ? client.rpc("exam_item_report",{p_version:version}) : null,
    teacher ? client.rpc("exam_bank") : null,
  ]);
  const scopes: Scope[] = scopesResponse?.data ?? [];
  const versions: Version[] = versionsResponse?.data ?? [];
  const preview = previewResponse?.data as Preview | null;
  const queue: Queue[] = queueResponse?.data ?? [];
  const selected = queue.find((item) => item.id === attempt);
  const grades: Grade[] = gradesResponse?.data ?? [];
  const reports: Report[] = reportsResponse.data ?? [];
  const items: Item[] = itemsResponse?.data ?? [];
  const bank: Bank[] = bankResponse?.data ?? [];
  const draft = preview?.settings;
  const selectedBank = bank.find((item) => item.id === query.bank);
  const failed = [scopesResponse,versionsResponse,previewResponse,queueResponse,gradesResponse,reportsResponse,itemsResponse,bankResponse].some((result) => result?.error);
  return <main id="main-content" dir="rtl" className="dashboard-width space-y-5 py-5">
    <h1 className="text-xl font-bold">إدارة الاختبارات والتقارير</h1>
    <Link href="/exams" className="text-primary underline">الاختبارات والنتائج</Link>
    {(failed || query.status === "failed") && <p role="alert">تعذّر إكمال العملية. راجع البيانات والصلاحيات.</p>}
    {query.status === "saved" && <p role="status">تم الحفظ.</p>}
    {owner && <section className="soft-card p-4"><h2 className="font-bold">تفويض الصلاحيات الأكاديمية</h2>
      <form action={manageExam} className="grid gap-2 sm:grid-cols-2">
        <Operation name="scope" />
        <label className="grid gap-1">معرّف الحساب<input name="actor" className="field" required /></label>
        <label className="grid gap-1">معرّف المقرر<input name="course" className="field" required /></label>
        <label className="grid gap-1">الصلاحية<select name="role" className="field"><option value="admin">إدارة أكاديمية</option><option value="manager">تقارير تشغيلية</option></select></label>
        <label className="grid gap-1">الإجراء<select name="grant" className="field"><option value="yes">منح</option><option value="no">إلغاء</option></select></label>
        <label className="grid gap-1 sm:col-span-2">السبب<input name="reason" className="field" required /></label>
        <button className={button}>حفظ الصلاحية</button>
      </form>
    </section>}
    {!!scopes.length && <section className="soft-card space-y-4 p-4">
      <h2 className="font-bold">الاختبارات والإصدارات</h2>
      <ul className="grid gap-2">{versions.map((item) => <li key={item.version}><Link className="text-primary underline" href={`?version=${item.version}`}>{item.title} · {states[item.state]} · {item.revision}</Link></li>)}</ul>
      {preview && version && <div className="space-y-2">
        <h3 className="font-bold">معاينة الإصدار · {draft?.title}</h3>
        <p className="whitespace-pre-wrap">{draft?.instructions}</p>
        <pre className="overflow-x-auto rounded border p-2 text-sm" dir="ltr">{JSON.stringify(preview.questions,null,2)}</pre>
        {draft && draft.state !== "archived" && <form action={manageExam}>
          <Operation name="transition" version={version} />
          <button className={button} name="state" value={draft.state==="draft"?"published":draft.state==="published"?"closed":"archived"}>
            {draft.state==="draft"?"نشر الإصدار":draft.state==="published"?"إغلاق الإصدار":"أرشفة الإصدار"}
          </button>
        </form>}
      </div>}
      <details open={!version || draft?.state === "draft"}><summary className="cursor-pointer font-semibold">{draft?.state === "draft" ? "تحرير المسودة" : draft ? "إنشاء مسودة جديدة لهذا الاختبار" : "إنشاء اختبار"}</summary>
        <form action={manageExam} className="mt-3 grid gap-2 sm:grid-cols-2">
          <Operation name="save" version={version} />
          {draft && <input type="hidden" name="exam" value={draft.exam} />}
          <label className="grid gap-1">نطاق الاختبار<select name="scope" className="field" required defaultValue={preview ? `${preview.course}:${preview.group_id ?? ""}` : ""}>
            <option value="">اختر المقرر أو المجموعة</option>{scopes.map((scope) => <option key={`${scope.course}:${scope.group_id}`} value={`${scope.course}:${scope.group_id ?? ""}`}>{scope.title}</option>)}
          </select></label>
          <label className="grid gap-1">العنوان<input name="title" className="field" required maxLength={160} defaultValue={draft?.title} /></label>
          <label className="grid gap-1 sm:col-span-2">التعليمات<textarea name="instructions" className="field" defaultValue={draft?.instructions} /></label>
          <label className="grid gap-1">يفتح في (القاهرة)<input name="opens_at" type="datetime-local" step="any" className="field" dir="ltr" required defaultValue={cairoOperationInput(draft?.opens_at ?? "")} /></label>
          <label className="grid gap-1">يغلق في (القاهرة)<input name="closes_at" type="datetime-local" step="any" className="field" dir="ltr" required defaultValue={cairoOperationInput(draft?.closes_at ?? "")} /></label>
          {draft && <><input type="hidden" name="original_opens_at" value={draft.opens_at} /><input type="hidden" name="original_closes_at" value={draft.closes_at} /></>}
          <label className="grid gap-1">المدة بالدقائق<input name="duration" type="number" min="1" max="1440" className="field" required defaultValue={draft ? draft.duration_seconds/60 : 30} /></label>
          <label className="grid gap-1">عدد المحاولات<input name="limit" type="number" min="1" className="field" required defaultValue={draft?.attempt_limit ?? 1} /></label>
          <label className="grid gap-1">نسبة النجاح<input name="pass" type="number" min="0" max="100" step="0.01" className="field" required defaultValue={draft?.pass_percent} /></label>
          <QuestionEditor id="exam-questions" key={`${version ?? "new"}:${selectedBank?.id ?? ""}`} initial={selectedBank?.questions ?? preview?.questions} />
          <button className={button}>حفظ المسودة</button>
        </form>
      </details>
      <details><summary className="cursor-pointer font-semibold">بنك الأسئلة</summary>
        <ul className="space-y-1">{bank.map((item) => <li key={item.id}><Link className="text-primary underline" href={`?bank=${item.id}${version ? `&version=${version}` : ""}`}>{item.title}</Link></li>)}</ul>
        <form action={manageExam} className="grid gap-2">
          <Operation name="bank" version={version} />
          <label className="grid gap-1">اسم البنك<input name="title" className="field" required /></label>
          <QuestionEditor id="bank-questions" />
          <button className={button}>إضافة بنك أسئلة</button>
        </form>
      </details>
    </section>}
    {preview && version && <section className="soft-card space-y-3 p-4">
      <h2 className="font-bold">التصحيح والنتائج</h2>
      <ul className="grid gap-2">{queue.map((item) => <li key={item.id}><Link className="text-primary underline" href={`?version=${version}&attempt=${item.id}`}>{item.student_name} · {item.released?"نتيجة منشورة":item.submitted_at?"تم التسليم":"محاولة جارية"}</Link></li>)}</ul>
      {attempt && grades.map((item) => <form key={item.ordinal} action={manageExam} className="grid gap-2 border-t py-3">
        <Operation name="grade" version={version} attempt={attempt} />
        <input type="hidden" name="ordinal" value={item.ordinal} />
        <p>{item.prompt}</p><p className="whitespace-pre-wrap">{item.response === null ? "بلا إجابة" : typeof item.response === "string" ? item.response : JSON.stringify(item.response)}</p>
        <label className="grid gap-1">الدرجة من {item.maximum}<input name="points" type="number" step="0.01" min="0" max={item.maximum} className="field" required defaultValue={item.awarded ?? undefined} /></label>
        <label className="grid gap-1">ملاحظات التصحيح<textarea name="feedback" className="field" defaultValue={item.feedback ?? ""} /></label>
        <label className="grid gap-1">سبب التعديل<input name="reason" className="field" /></label>
        <button className={button}>حفظ الدرجة</button>
      </form>)}
      {!!grades.length && <form action={manageExam}><Operation name="release" version={version} attempt={attempt} /><button className={button}>نشر النتيجة</button></form>}
      <details><summary>تسهيلات المحاولات والوقت</summary>
        <form action={manageExam} className="grid gap-2">
          <Operation name="accommodate" version={version} attempt={attempt} /><input type="hidden" name="exam" value={draft?.exam} />
          <label className="grid gap-1">معرّف الطالب<input name="student" className="field" required defaultValue={selected?.student} /></label>
          <label className="grid gap-1">إجمالي المحاولات الإضافية<input name="extra" type="number" min="1" className="field" /></label>
          {attempt && <label className="grid gap-1">الموعد الممتد (القاهرة)<input name="deadline" type="datetime-local" step="any" className="field" dir="ltr" /></label>}
          <label className="grid gap-1">السبب<input name="reason" className="field" required /></label>
          <button className={button}>حفظ التسهيل</button>
        </form>
      </details>
      {draft?.state==="archived" && <form action={manageExam} className="grid gap-2">
        <Operation name="release-answers" version={version} />
        <input type="hidden" name="exam" value={draft.exam} />
        <label className="grid gap-1">سبب إتاحة الإجابات الصحيحة<input name="reason" className="field" required /></label>
        <button className={button}>إتاحة الإجابات للاختبار المؤرشف</button>
      </form>}
      {!!items.length && <><h3 className="font-bold">تحليل الأسئلة</h3><ul>{items.map((item) => <li key={item.ordinal}>{item.prompt} · {item.answered} إجابة · متوسط {item.average_points ?? "—"} / {item.maximum}</li>)}</ul></>}
    </section>}
    <section className="soft-card space-y-3 p-4"><h2 className="font-bold">تقارير المقررات والمجموعات</h2>
      {!reports.length && <p>لا توجد تقارير في نطاق صلاحياتك.</p>}
      {reports.map((item) => <article className="border-b pb-3" key={item.version}>
        <h3 className="font-semibold">{item.course_title}{item.group_name&&` · ${item.group_name}`} · {item.title}</h3>
        <p>المؤهلون {item.eligible_count} · غائب {item.absent} · غير مكتمل {item.incomplete} · تم التسليم {item.submitted} · بانتظار التصحيح {item.awaiting_grading}</p>
        <p>المشاركة {item.eligible_count ? Math.round(100*(item.eligible_count-item.absent)/item.eligible_count)+"٪" : "—"} · الإكمال {item.eligible_count ? Math.round(100*item.submitted/item.eligible_count)+"٪" : "—"}</p>
        {item.passed !== null && item.failed !== null && <p>ناجح {item.passed} · راسب {item.failed} · النجاح {item.passed+item.failed ? Math.round(100*item.passed/(item.passed+item.failed))+"٪" : "—"} · المتوسط {item.average_score === null ? "—" : Number(item.average_score).toFixed(2)+"٪"} · الأعلى {item.highest_score === null ? "—" : Number(item.highest_score).toFixed(2)+"٪"}</p>}
      </article>)}
    </section>
  </main>;
}
