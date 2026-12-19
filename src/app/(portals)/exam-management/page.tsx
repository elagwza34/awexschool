import Link from "next/link";
import {GradingOptions} from "@/features/exams/grading-options";
import { notFound, redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { manageExam } from "@/features/exams/actions";
import { QuestionEditor } from "@/features/exams/question-editor";
import { cairoOperationInput } from "@/features/sessions/session-time";
import { cn } from "@/shared/utils/class-names";

type Scope = { course: string; group_id: string | null; title: string };
type Version = { exam: string; version: string; title: string; state: string; revision: number };
type Queue = { id: string; student: string; student_name: string; submitted_at: string | null; released: boolean };
type Grade = { ordinal: number; prompt: string; response: unknown; maximum: number; awarded: number | null; feedback: string | null };
type Report = { version: string; title: string; course_title: string; group_name: string | null; eligible_count: number; absent: number; incomplete: number; submitted: number; awaiting_grading: number; failed: number | null; passed: number | null; average_score: number | null; highest_score: number | null };
type Item = { ordinal: number; prompt: string; answered: number; average_points: number | null; maximum: number };
type Bank = { id: string; title: string; questions: unknown[] };
type Preview = { course: string; group_id: string | null; settings: { exam: string; state: string; title: string; instructions: string; opens_at: string; closes_at: string; duration_seconds: number; attempt_limit: number; pass_percent: number }; questions: unknown[] };

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const states: Record<string, string> = { draft: "مسودة", published: "منشور", closed: "مغلق", archived: "مؤرشف" };
const stateColors: Record<string, string> = { draft: "text-muted-foreground", published: "text-success", closed: "text-destructive", archived: "text-muted-foreground" };

function Operation({ name, version, attempt }: { name: string; version?: string; attempt?: string }) {
  return <><input type="hidden" name="operation" value={name} />{version && <input type="hidden" name="version" value={version} />}{attempt && <input type="hidden" name="attempt" value={attempt} />}</>;
}

const tabs = [
  { key: "overview", label: "نظرة عامة" },
  { key: "exams", label: "إدارة الاختبارات" },
  { key: "grading", label: "التصحيح والنتائج" },
  { key: "reports", label: "التقارير" },
];

export default async function ExamManagementPage({ searchParams }: { searchParams: Promise<{ version?: string; attempt?: string; bank?: string; status?: string; tab?: string }> }) {
  const [account, client, query] = await Promise.all([getAccount(), sessionClient(), searchParams]);
  if (!account || !client) redirect("/login?next=%2Fexam-management");
  const owner = account.roles.includes("admin");
  if (!owner && !account.roles.includes("manager")) notFound();
  const version = query.version && uuid.test(query.version) ? query.version : undefined;
  const attempt = query.attempt && uuid.test(query.attempt) ? query.attempt : undefined;
  const activeTab = tabs.find((t) => t.key === query.tab)?.key ?? "overview";
  const [scopesResponse, versionsResponse, previewResponse, queueResponse, gradesResponse, reportsResponse, itemsResponse, bankResponse] = await Promise.all([
    owner ? client.rpc("exam_author_scopes") : null,
    owner ? client.rpc("exam_staff_versions") : null,
    owner && version ? client.rpc("exam_staff_preview",{p_version:version}) : null,
    owner && version ? client.rpc("exam_grade_queue",{p_version:version}) : null,
    owner && attempt ? client.rpc("exam_grade_view",{p_attempt:attempt}) : null,
    client.rpc("exam_reports"),
    owner && version ? client.rpc("exam_item_report",{p_version:version}) : null,
    owner ? client.rpc("exam_bank") : null,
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
  const allTabs = owner ? [...tabs, { key: "permissions", label: "تفويض الصلاحيات" }] : tabs;
  return (
    <main id="main-content" dir="rtl" className="dashboard-width space-y-6 py-5">
      {activeTab==="permissions"&&owner&&<GradingOptions manage/>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">إدارة الاختبارات والتقارير</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            إنشاء الاختبارات، إدارة الإصدارات، تصحيح المحاولات، ومراقبة التقارير الأكاديمية
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/exam-management" className="min-h-11 inline-flex items-center rounded-md border border-border px-3 text-sm hover:bg-secondary">
            إدارة الاختبارات والتقارير
          </Link>
        </div>
      </div>

      {(failed || query.status === "failed") && (
        <p role="alert" className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          تعذّر إكمال العملية. راجع البيانات والصلاحيات.
        </p>
      )}
      {query.status === "saved" && (
        <p role="status" className="rounded-lg border border-success/50 bg-success/10 p-3 text-sm text-success">تم الحفظ.</p>
      )}

      <nav aria-label="أقسام إدارة الاختبارات" className="flex gap-2 overflow-x-auto border-b border-border">
        {allTabs.map((t) => (
          <Link
            key={t.key}
            href={`/exam-management?tab=${t.key}${version ? `&version=${version}` : ""}${attempt ? `&attempt=${attempt}` : ""}${query.bank ? `&bank=${query.bank}` : ""}`}
            aria-current={activeTab === t.key ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-3 text-sm font-semibold transition-colors",
              activeTab === t.key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:bg-muted/50 hover:text-primary"
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {/* Overview Tab */}
      {activeTab === "overview" && (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="soft-card p-4">
            <p className="text-sm text-muted-foreground">المسودات</p>
            <p className="text-2xl font-bold">{versions.filter((v) => v.state === "draft").length}</p>
          </div>
          <div className="soft-card p-4">
            <p className="text-sm text-muted-foreground">المنشور</p>
            <p className="text-2xl font-bold">{versions.filter((v) => v.state === "published").length}</p>
          </div>
          <div className="soft-card p-4">
            <p className="text-sm text-muted-foreground">مغلق</p>
            <p className="text-2xl font-bold">{versions.filter((v) => v.state === "closed").length}</p>
          </div>
          <div className="soft-card p-4">
            <p className="text-sm text-muted-foreground">مؤرشف</p>
            <p className="text-2xl font-bold">{versions.filter((v) => v.state === "archived").length}</p>
          </div>
        </section>
      )}

      {/* Exams Tab */}
      {activeTab === "exams" && !!scopes.length && (
        <section className="space-y-5">
          <div className="soft-card space-y-4 p-4">
            <h2 className="font-bold">الاختبارات والإصدارات</h2>
            <ul className="grid gap-2">
              {versions.map((item) => (
                <li key={item.version} className="soft-card p-3 flex items-center justify-between gap-3">
                  <Link className="text-primary underline" href={`?tab=exams&version=${item.version}`}>
                    {item.title}
                  </Link>
                  <span className={cn("text-sm font-medium", stateColors[item.state] || "text-muted-foreground")}>
                    {states[item.state]}
                  </span>
                  <span className="text-sm text-muted-foreground">الإصدار {item.revision}</span>
                </li>
              ))}
            </ul>

            {preview && version && (
              <div className="mt-4 space-y-3">
                <h3 className="font-bold">معاينة الإصدار · {draft?.title}</h3>
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">{draft?.instructions}</p>
                <pre className="overflow-x-auto rounded border border-border p-2 text-xs text-muted-foreground" dir="ltr">
                  {JSON.stringify(preview.questions, null, 2)}
                </pre>
                {draft && draft.state !== "archived" && (
                  <form action={manageExam} className="mt-2 flex gap-2">
                    <Operation name="transition" version={version} />
                    <button
                      className={cn("min-h-11 rounded-lg px-4", draft.state === "draft" ? "bg-success text-success-foreground" : "bg-primary text-primary-foreground")}
                      name="state"
                      value={draft.state === "draft" ? "published" : draft.state === "published" ? "closed" : "archived"}
                    >
                      {draft.state === "draft" ? "نشر الإصدار" : draft.state === "published" ? "إغلاق الإصدار" : "أرشفة الإصدار"}
                    </button>
                  </form>
                )}
              </div>
            )}
            <details
              open={!version || draft?.state === "draft"}
              className="mt-4"
            >
              <summary className="cursor-pointer font-semibold flex items-center gap-1">
                {draft?.state === "draft" ? "تحرير المسودة" : draft ? "إنشاء مسودة جديدة لهذا الاختبار" : "إنشاء اختبار"}
              </summary>
              <form action={manageExam} className="mt-3 grid gap-3 sm:grid-cols-2">
                <Operation name="save" version={version} />
                {draft && <input type="hidden" name="exam" value={draft.exam} />}
                <label className="grid gap-1">
                  <span className="text-sm font-semibold">نطاق الاختبار</span>
                  <select name="scope" className="field" required defaultValue={preview ? `${preview.course}:${preview.group_id ?? ""}` : ""}>
                    <option value="">اختر المقرر أو المجموعة</option>
                    {scopes.map((scope) => (
                      <option key={`${scope.course}:${scope.group_id}`} value={`${scope.course}:${scope.group_id ?? ""}`}>
                        {scope.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1">
                  <span className="text-sm font-semibold">العنوان</span>
                  <input name="title" className="field" required maxLength={160} defaultValue={draft?.title} />
                </label>
                <label className="grid gap-1 sm:col-span-2">
                  <span className="text-sm font-semibold">التعليمات</span>
                  <textarea name="instructions" className="field" defaultValue={draft?.instructions} />
                </label>
                <label className="grid gap-1">
                  <span className="text-sm font-semibold">يفتح في (القاهرة)</span>
                  <input name="opens_at" type="datetime-local" step="any" className="field" dir="ltr" required defaultValue={cairoOperationInput(draft?.opens_at ?? "")} />
                </label>
                <label className="grid gap-1">
                  <span className="text-sm font-semibold">يغلق في (القاهرة)</span>
                  <input name="closes_at" type="datetime-local" step="any" className="field" dir="ltr" required defaultValue={cairoOperationInput(draft?.closes_at ?? "")} />
                </label>
                {draft && (
                  <>
                    <input type="hidden" name="original_opens_at" value={draft.opens_at} />
                    <input type="hidden" name="original_closes_at" value={draft.closes_at} />
                  </>
                )}
                <label className="grid gap-1">
                  <span className="text-sm font-semibold">المدة بالدقائق</span>
                  <input name="duration" type="number" min="1" max="1440" className="field" required defaultValue={draft ? draft.duration_seconds / 60 : 30} />
                </label>
                <label className="grid gap-1">
                  <span className="text-sm font-semibold">عدد المحاولات</span>
                  <input name="limit" type="number" min="1" className="field" required defaultValue={draft?.attempt_limit ?? 1} />
                </label>
                <label className="grid gap-1">
                  <span className="text-sm font-semibold">نسبة النجاح</span>
                  <input name="pass" type="number" min="0" max="100" step="0.01" className="field" required defaultValue={draft?.pass_percent} />
                </label>
                <div className="sm:col-span-2">
                  <QuestionEditor
                    id="exam-questions"
                    key={`${version ?? "new"}:${selectedBank?.id ?? ""}`}
                    initial={selectedBank?.questions ?? preview?.questions}
                  />
                </div>
                <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">حفظ المسودة</button>
              </form>
            </details>
            <details className="mt-4">
              <summary className="cursor-pointer font-semibold">بنك الأسئلة</summary>
              <ul className="mt-2 space-y-1">
                {bank.map((item) => (
                  <li key={item.id} className="soft-card p-2">
                    <Link className="text-primary underline" href={`?tab=exams&bank=${item.id}${version ? `&version=${version}` : ""}`}>
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
              <form action={manageExam} className="mt-3 grid gap-2 sm:grid-cols-2">
                <Operation name="bank" version={version} />
                <label className="grid gap-1">
                  <span className="text-sm font-semibold">اسم البنك</span>
                  <input name="title" className="field" required />
                </label>
                <div className="sm:col-span-2">
                  <QuestionEditor id="bank-questions" />
                </div>
                <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">إضافة بنك أسئلة</button>
              </form>
            </details>
          </div>
        </section>
      )}
      {/* Grading Tab */}
      {activeTab === "grading" && preview && version && (
        <section className="space-y-5">
          <div className="soft-card space-y-4 p-4">
            <h2 className="font-bold">قائمة الانتظار للتصحيح</h2>
            {!queue.length && <p className="text-sm text-muted-foreground">لا توجد محاولات قيد الانتظار للتصحيح في هذا الإصدار.</p>}
            <ul className="grid gap-2">
              {queue.map((item) => (
                <li key={item.id} className="soft-card p-3 flex items-center justify-between gap-3">
                  <Link className="text-primary underline" href={`?tab=grading&version=${version}&attempt=${item.id}`}>
                    {item.student_name}
                  </Link>
                  <span className={cn("text-sm font-medium", item.released ? "text-success" : item.submitted_at ? "text-primary" : "text-muted-foreground")}>
                    {item.released ? "نتيجة منشورة" : item.submitted_at ? "تم التسليم" : "محاولة جارية"}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {attempt && grades.length > 0 && (
            <div className="soft-card space-y-3 p-4">
              <h2 className="font-bold">تصحيح المحاولة</h2>
              {grades.map((item) => (
                <form key={item.ordinal} action={manageExam} className="grid gap-3 border-t pt-3 sm:grid-cols-2">
                  <Operation name="grade" version={version} attempt={attempt} />
                  <input type="hidden" name="ordinal" value={item.ordinal} />
                  <div className="col-span-2">
                    <p className="font-semibold">{item.prompt}</p>
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                      {item.response === null ? "بلا إجابة" : typeof item.response === "string" ? item.response : JSON.stringify(item.response)}
                    </p>
                  </div>
                  <label className="grid gap-1">
                    <span className="text-sm font-semibold">الدرجة من {item.maximum}</span>
                    <input name="points" type="number" step="0.01" min="0" max={item.maximum} className="field" required defaultValue={item.awarded ?? undefined} />
                  </label>
                  <label className="grid gap-1 sm:col-span-2">
                    <span className="text-sm font-semibold">ملاحظات التصحيح</span>
                    <textarea name="feedback" className="field" defaultValue={item.feedback ?? ""} />
                  </label>
                  <label className="grid gap-1 sm:col-span-2">
                    <span className="text-sm font-semibold">سبب التعديل</span>
                    <input name="reason" className="field" />
                  </label>
                  <div className="sm:col-span-2 flex gap-2">
                    <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">حفظ الدرجة</button>
                  </div>
                </form>
              ))}
              <div className="mt-3 flex gap-2">
                <form action={manageExam}>
                  <Operation name="release" version={version} attempt={attempt} />
                  <button className="min-h-11 rounded-lg bg-success px-4 text-success-foreground">نشر النتيجة</button>
                </form>
              </div>
            </div>
          )}
          <details className="mt-4">
            <summary className="cursor-pointer font-semibold">تسهيلات المحاولات والوقت</summary>
            <form action={manageExam} className="mt-3 grid gap-3 sm:grid-cols-2">
              <Operation name="accommodate" version={version} attempt={attempt} />
              <input type="hidden" name="exam" value={draft?.exam} />
              <label className="grid gap-1">
                <span className="text-sm font-semibold">معرّف الطالب</span>
                <input name="student" className="field" required defaultValue={selected?.student} />
              </label>
              <label className="grid gap-1">
                <span className="text-sm font-semibold">إجمالي المحاولات الإضافية</span>
                <input name="extra" type="number" min="1" className="field" />
              </label>
              {attempt && (
                <label className="grid gap-1">
                  <span className="text-sm font-semibold">الموعد الممتد (القاهرة)</span>
                  <input name="deadline" type="datetime-local" step="any" className="field" dir="ltr" />
                </label>
              )}
              <label className="grid gap-1 sm:col-span-2">
                <span className="text-sm font-semibold">السبب</span>
                <input name="reason" className="field" required />
              </label>
              <div className="sm:col-span-2 flex gap-2">
                <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">حفظ التسهيل</button>
              </div>
            </form>
          </details>

          {draft?.state === "archived" && (
            <div className="mt-4 soft-card p-4">
              <h3 className="font-bold">إتاحة الإجابات الصحيحة</h3>
              <form action={manageExam} className="mt-3 grid gap-2 sm:grid-cols-2">
                <Operation name="release-answers" version={version} />
                <input type="hidden" name="exam" value={draft.exam} />
                <label className="grid gap-1 sm:col-span-2">
                  <span className="text-sm font-semibold">سبب إتاحة الإجابات الصحيحة</span>
                  <input name="reason" className="field" required />
                </label>
                <div className="sm:col-span-2 flex gap-2">
                  <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">إتاحة الإجابات للاختبار المؤرشف</button>
                </div>
              </form>
            </div>
          )}

          {!!items.length && (
            <div className="mt-4 soft-card p-4">
              <h3 className="font-bold">تحليل الأسئلة</h3>
              <ul className="mt-2 space-y-1">
                {items.map((item) => (
                  <li key={item.ordinal} className="text-sm">
                    {item.prompt} · {item.answered} إجابة · متوسط {item.average_points ?? "—"} / {item.maximum}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      {/* Reports Tab */}
      {activeTab === "reports" && (
        <section className="space-y-4">
          <div className="soft-card p-4">
            <h2 className="font-bold">تقارير المقررات والمجموعات</h2>
            {!reports.length && <p className="text-sm text-muted-foreground">لا توجد تقارير في نطاق صلاحياتك.</p>}
            {reports.map((item) => (
              <article key={item.version} className="border-b border-border pb-4 last:border-0">
                <h3 className="font-semibold">{item.course_title}{item.group_name ? ` · ${item.group_name}` : ""} · {item.title}</h3>
                <p className="text-sm text-muted-foreground">
                  المؤهلون {item.eligible_count} · غائب {item.absent} · غير مكتمل {item.incomplete} · تم التسليم {item.submitted} · بانتظار التصحيح {item.awaiting_grading}
                </p>
                <p className="text-sm text-muted-foreground">
                  المشاركة {item.eligible_count ? Math.round(100 * (item.eligible_count - item.absent) / item.eligible_count) + "٪" : "—"} ·
                  الإكمال {item.eligible_count ? Math.round(100 * item.submitted / item.eligible_count) + "٪" : "—"}
                </p>
                {item.passed !== null && item.failed !== null && (
                  <p className="text-sm text-muted-foreground">
                    ناجح {item.passed} · راسب {item.failed} · النجاح {item.passed + item.failed ? Math.round(100 * item.passed / (item.passed + item.failed)) + "٪" : "—"} ·
                    المتوسط {item.average_score === null ? "—" : Number(item.average_score).toFixed(2) + "٪"} ·
                    الأعلى {item.highest_score === null ? "—" : Number(item.highest_score).toFixed(2) + "٪"}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Permissions Tab (Owner only) */}
      {activeTab === "permissions" && owner && (
        <section className="space-y-4">
          <div className="soft-card p-4">
            <h2 className="font-bold">تفويض الصلاحيات الأكاديمية</h2>
            <p className="text-sm text-muted-foreground">منح أو إلغاء صلاحيات الإدارة الأكاديمية والتقارير التشغيلية لمستخدمين على مقررات معينة.</p>
            <form action={manageExam} className="mt-4 grid gap-3 sm:grid-cols-2">
              <Operation name="scope" />
              <label className="grid gap-1">
                <span className="text-sm font-semibold">معرّف الحساب</span>
                <input name="actor" className="field" required />
              </label>
              <label className="grid gap-1">
                <span className="text-sm font-semibold">معرّف المقرر</span>
                <input name="course" className="field" required />
              </label>
              <label className="grid gap-1">
                <span className="text-sm font-semibold">الصلاحية</span>
                <select name="role" className="field">
                  <option value="admin">إدارة أكاديمية</option>
                  <option value="manager">تقارير تشغيلية</option>
                </select>
              </label>
              <label className="grid gap-1">
                <span className="text-sm font-semibold">الإجراء</span>
                <select name="grant" className="field">
                  <option value="yes">منح</option>
                  <option value="no">إلغاء</option>
                </select>
              </label>
              <label className="grid gap-1 sm:col-span-2">
                <span className="text-sm font-semibold">السبب</span>
                <input name="reason" className="field" required />
              </label>
              <div className="sm:col-span-2 flex gap-2">
                <button className="min-h-11 rounded-lg bg-primary px-4 text-primary-foreground">حفظ الصلاحية</button>
              </div>
            </form>
          </div>
        </section>
      )}

      {activeTab === "permissions" && !owner && (
        <div className="soft-card p-4 rounded-lg border border-destructive/50 bg-destructive/5">
          <p className="text-sm text-destructive">هذا القسم متاح لصاحب الحساب (المالك) فقط.</p>
        </div>
      )}
    </main>
  );
}
