import { sessionClient } from "@/lib/supabase/server";
import { decideProfileChange, requestProfileChange } from "./profile-change-actions";

export async function ProfileChangeForm({userId,bio,qualification}:{userId:string;bio?:string|null;qualification?:string|null}) {
  const db = await sessionClient();
  const history = await db?.from("teacher_profile_changes").select("approved,reason,reviewed_at")
    .eq("teacher_id",userId).order("created_at",{ascending:false}).limit(1);
  if (!history || history.error) return <p role="status">تعديل الملف غير متاح حاليًا.</p>;
  const last = history.data?.[0];
  if (last && !last.reviewed_at) return <p role="status">طلب تعديل الملف قيد المراجعة. تظل بياناتك الحالية ظاهرة لحين الاعتماد.</p>;
  return <form action={requestProfileChange} className="soft-card grid gap-3 p-4">
    <h2 className="font-bold">طلب تحديث الملف المهني</h2>
    {last && <p>{last.approved ? "اعتمدت الإدارة آخر تعديل." : "أعيد الطلب للتعديل · " + last.reason}</p>}
    <label>رقم التواصل<input className="field" type="tel" name="phone" required pattern="[+]?[0-9]{8,15}" dir="ltr" autoComplete="tel" /></label>
    <label>المؤهل<input className="field" name="qualification" defaultValue={qualification ?? ""} required minLength={2} maxLength={160} /></label>
    <label>النبذة المهنية<textarea className="field min-h-32" name="bio" defaultValue={bio ?? ""} required minLength={20} maxLength={1500} /></label>
    <button className="min-h-11 rounded-lg bg-primary px-3 font-semibold text-primary-foreground">إرسال التعديلات للإدارة</button>
  </form>;
}

export async function ProfileReviewQueue() {
  const db = await sessionClient();
  const queue = await db?.from("teacher_profile_changes").select("id,bio,phone,qualification,teacher_id")
    .is("reviewed_at",null).order("created_at").limit(25);
  if (!queue || queue.error) return <p role="status">تعذّر تحميل تعديلات الملفات المهنية.</p>;
  if (!queue.data?.length) return null;
  const profiles = await db?.from("teacher_profiles").select("user_id,full_name").in("user_id",queue.data.map(row=>row.teacher_id));
  return <section className="grid gap-3">
    <h2 className="font-bold">طلبات تعديل الملفات المهنية</h2>
    {queue.data.map(row => <form key={row.id} action={decideProfileChange.bind(null,row.id)} className="soft-card grid gap-2 break-words p-4">
      <h3 className="font-semibold">{profiles?.data?.find(profile=>profile.user_id===row.teacher_id)?.full_name ?? row.teacher_id}</h3>
      <p>{row.qualification} · <bdi>{row.phone}</bdi></p><p>{row.bio}</p>
      <label>سبب الرفض عند إعادة الطلب<input className="field" name="reason" maxLength={500} /></label>
      <div className="flex gap-3">
        <button className="min-h-11 px-3 font-bold text-primary" name="decision" value="approve">اعتماد التعديل</button>
        <button className="min-h-11 px-3 font-bold text-destructive" name="decision" value="reject">إعادة للتعديل</button>
      </div>
    </form>)}
  </section>;
}
