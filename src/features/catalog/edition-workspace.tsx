import { Records } from "@/shared/components/ui/records";
import Image from "next/image";
import {extraGrades} from "@/features/teachers/teacher-reviews";
import {ReviewForm} from "@/features/teachers/review-form";
import { storagePublicUrl } from "@/shared/utils/storage-urls";
import { randomUUID } from "node:crypto";
import { LessonMaterial } from "./lesson-material";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { EditionEditor, ReviewEdition, type Edition } from "./edition-editor";

const states = { draft: "مسودة", review: "قيد المراجعة", approved: "جاهزة للنشر", rejected: "مطلوب تعديل", published: "منشورة" };

export async function EditionWorkspace({ admin = false }: { admin?: boolean }) {
  const account = await getAccount();
  const client = await sessionClient();
  const catalog = ownerClient();
  if (!account?.roles.includes(admin ? "admin" : "teacher") || !client || !catalog) return null;
  const query = client.from("course_editions").select("id,course_id,title,description,units,state,revision,reason,cover_path,sequential").order("revision", { ascending: false });
  const result = await (admin ? query.in("state", ["approved","review","rejected","published"]) : query.eq("author_id", account.user.id));
  if (result.error) return <p role="alert">تعذّر تحميل نسخ المقررات.</p>;
  const rows = (result.data ?? []) as Edition[];
  const ids = [...new Set(rows.map(row => row.course_id))];
  const courses = ids.length ? await catalog.from("courses").select("id,grade_id,track").in("id", ids) : null;
  const allowed=admin?null:await client.rpc("teacher_edition_grades");
  if(!admin&&!Array.isArray(allowed?.data)) return <p role="alert">تعذر تحميل الصفوف المعتمدة.</p>;
  const grades = admin || !allowed?.data?.length ? null : await client.from("grades").select("id,name").in("id",allowed.data).order("position");
  const choices=[...(grades?.data??[]),...(!admin?await extraGrades():[])];
  if (courses?.error || grades?.error) return <p role="alert">تعذّر تحميل بيانات المقررات.</p>;
  const list = rows.map(row => {
      const course = courses?.data?.find(c => c.id === row.course_id);
      const latest = rows.find(r => r.course_id === row.course_id) === row;
      return <details key={row.id + row.state} className="soft-card break-words p-4">
        <summary className="min-h-11 cursor-pointer font-bold">
          {admin?<>{row.title} · نسخة {row.revision} · {states[row.state]}</>:<>
            {storagePublicUrl(row.cover_path)&&<Image alt="" src={storagePublicUrl(row.cover_path)!} unoptimized width={96} height={64} className="me-3 inline-block h-16 rounded-lg object-cover"/>}
            {row.title} · نسخة {row.revision} <span className="ts-pill" data-state={row.state}>{states[row.state]}</span>
            <span className="mt-2 block text-sm font-normal text-muted-foreground">
              {[choices.find(g=>g.id===course?.grade_id)?.name,course?.track,"الوحدات "+row.units.length,
                "الدروس "+row.units.reduce((n,u)=>n+u.lessons.length,0)].filter(Boolean).join(" · ")}
            </span>
          </>}
        </summary>
        <p>{row.description}</p>
        {row.state==="published"&&<ReviewForm mode="content" id={row.id} label="طلب تعويض استثنائي عن إنتاج النسخة">
          <label>مرجع التكليف<input className="field" name="reference" required minLength={2} maxLength={100}/></label>
          <label>نطاق العمل المنجز<textarea className="field" name="work" required minLength={3} maxLength={1000}/></label>
          <label>إثبات التسليم<textarea className="field" name="evidence" required minLength={3} maxLength={1000}/></label>
        </ReviewForm>}
        {row.reason && <p>سبب القرار — {row.reason}</p>}
        {storagePublicUrl(row.cover_path)&&<a className="underline" href={storagePublicUrl(row.cover_path)!} target="_blank" rel="noreferrer">معاينة الغلاف</a>}
        {row.units.map((unit, index) => <section key={index} className="my-3">
          <h3 className="font-bold">{unit.title}</h3>
          {unit.lessons.map((lesson, j) => <div key={j}><h4>{lesson.title}</h4><p className="whitespace-pre-wrap">{lesson.body}</p><LessonMaterial {...lesson}/></div>)}
        </section>)}
        {admin && (row.state === "review" || row.state === "approved") && <ReviewEdition edition={row} />}
        {!admin && course && latest && ["published","draft","rejected"].includes(row.state) &&
          <EditionEditor edition={row} grades={choices} course={course} id={row.state === "draft" ? row.id : randomUUID()} />}
      </details>;
    });
  return <section className="space-y-3" aria-label="نسخ المقررات">
    <h2 className="text-xl font-bold">{admin ? "مراجعة المحتوى وسجل القرارات" : "إعداد المقررات"}</h2>
    {!admin && !choices.length && <p>يلزم اعتماد الصف والمادة من الإدارة قبل إنشاء مقرر.</p>}
    {!admin && !!choices.length && <details className="soft-card p-4" key={rows.length}>
      <summary className="ts-create min-h-11 cursor-pointer font-semibold">إنشاء مقرر جديد</summary>
      <EditionEditor grades={choices} id={randomUUID()} />
    </details>}
    {!rows.length && <p>{admin ? "لا توجد نسخ تنتظر قرارًا." : <span className="ts-empty">لم تُنشئ نسخة حتى الآن.</span>}</p>}
    {admin ? list : <Records label="بحث باسم المقرر" layout="list" labels={rows.map(row=>row.title)}
      categories={rows.map(row=>states[row.state])}>{list}</Records>}
  </section>;
}
