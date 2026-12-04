import Link from "next/link";
import type { sessionClient } from "@/lib/supabase/server";
import { cairoSessionInput } from "@/features/sessions/session-time";
import { updateRemedialSession } from "./actions";

type Session = { id: string; title: string; starts_at: string; ends_at: string; status: string };
const statusLabels: Record<string, string> = { scheduled: "مجدولة", completed: "مكتملة", cancelled: "ملغاة" };
const errors: Record<string, string> = {
  "session-invalid": "راجع العنوان والموعد والمدة ورابط المشاركة.",
  "session-conflict": "يتعارض الموعد مع حصة أخرى للفصل أو المدرس.",
  "session-failed": "تعذّر حفظ الحصة. راجع صلاحياتك وحالة الفصل وموعد الحصة.",
};

export async function RemedialSessionSchedule({ client, classId, path, role, canSchedule, classStatus, state }: {
  client: NonNullable<Awaited<ReturnType<typeof sessionClient>>>;
  classId: string; path: string; role: string; canSchedule: boolean; classStatus: string; state?: string;
}) {
  const { data, error } = await client.from("class_sessions").select("id,title,starts_at,ends_at,status")
    .eq("remedial_class_id", classId).order("starts_at").order("id");
  const action = updateRemedialSession.bind(null, path, classId);
  const now = new Date().getTime();
  const date = new Intl.DateTimeFormat("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" });
  const canJoin = role === "teacher" || role === "student";
  const canSave = canSchedule && (classStatus === "scheduled" || classStatus === "active");
  function editor(session?: Session) {
    return <form action={action} className="grid gap-2 sm:grid-cols-2">
      {session && <input type="hidden" name="session" value={session.id} />}
      <label>عنوان الحصة<input className="field" name="title" required minLength={2} maxLength={160} defaultValue={session?.title} /></label>
      <label>موعد الحصة بتوقيت القاهرة<input className="field" name="starts" type="datetime-local" required
        defaultValue={session && cairoSessionInput(new Date(session.starts_at))} /></label>
      <label>المدة بالدقائق<input className="field" name="duration" type="number" min={15} max={480} required
        defaultValue={session ? (Date.parse(session.ends_at) - Date.parse(session.starts_at)) / 60_000 : 60} /></label>
      <label>رابط Google Meet أو Zoom<input className="field" name="meeting" type="url" maxLength={500} />
        {session && <span className="text-sm text-muted-foreground">اترك الحقل فارغًا للاحتفاظ بالرابط الحالي.</span>}
      </label>
      <button className="min-h-11 underline" name="operation" value="save">حفظ الحصة</button>
    </form>;
  }

  return <section className="space-y-3" aria-label="حصص الفصل">
    <h3 className="font-bold">حصص الفصل</h3>
    {state && errors[state] && <p role="alert">{errors[state]}</p>}
    {error && <p role="alert">تعذّر تحميل جدول الفصل.</p>}
    {data?.length === 0 && <p>لا توجد حصص متاحة.</p>}
    <ul className="space-y-3">{data?.map((session) => {
      const starts = Date.parse(session.starts_at);
      const ends = Date.parse(session.ends_at);
      return <li key={session.id} className="space-y-2 rounded-md border p-3">
        <p className="break-words">{session.title} · {date.format(starts)} · {statusLabels[session.status]}</p>
        {canJoin && session.status === "scheduled" && starts <= now && now < ends &&
          <Link className="inline-flex min-h-11 items-center underline" href={`/${role}/session-meeting?session=${session.id}`}>الانضمام للحصة</Link>}
        {["teacher", "student", "parent", "admin"].includes(role) && starts <= now && session.status !== "cancelled" &&
          <Link className="inline-flex min-h-11 items-center underline" href={`/${role}/attendance?session=${session.id}`}>الحضور</Link>}
        {canSchedule && session.status === "scheduled" && <>
          {canSave && starts > now && <details><summary className="cursor-pointer">تعديل الموعد</summary>{editor(session)}</details>}
          {(starts > now || ends <= now) && <form action={action}>
            <input type="hidden" name="session" value={session.id} />
            <button className="min-h-11 underline" name="operation" value={starts > now ? "cancel" : "complete"}>
              {starts > now ? "إلغاء الحصة" : "إكمال الحصة"}
            </button>
          </form>}
        </>}
      </li>;
    })}</ul>
    {canSave && <details><summary className="cursor-pointer">جدولة حصة</summary>{editor()}</details>}
  </section>;
}
