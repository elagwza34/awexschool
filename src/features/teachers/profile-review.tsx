import {linkedProfiles} from "./profile-status-data";
import {RequiredProgress} from "./required-progress";
import {CorrectionPanel} from "./correction-panel";
import {correctionState} from "./correction-data";
import {openTargets} from "./correction-model";
import { WhatsAppPhone } from "@/shared/components/whatsapp-phone";
import {AdminDataTable} from "@/dashboards/admin/components/admin-data-table";
import {directoryPage,type DirectoryQuery} from "@/features/auth/admin-directory";
import {ProfileDecisionForm} from "./profile-decision-form";
import { EducationalName } from "./educational-name";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { decideProfileChange, requestProfileChange } from "./profile-change-actions";

export async function ProfileChangeForm({userId,bio,qualification}:{userId:string;bio?:string|null;qualification?:string|null}) {
  const account=await getAccount();
  if(account?.user.id!==userId||!account.roles.includes("teacher")) return null;
  const db = await sessionClient();
  const current=await db?.from("teacher_profiles").select("bio,qualification,onboarding_details").eq("user_id",userId).maybeSingle();
  const history = await db?.from("teacher_profile_changes").select("id,approved,reason,reviewed_at")
    .eq("teacher_id",userId).order("created_at",{ascending:false}).limit(1);
  if (!history || history.error) return <p role="status">تعديل الملف غير متاح حاليًا.</p>;
  const last = history.data?.[0];
  const scope=last?await correctionState(last.id,true):null;
  return <>

    {scope&&last&&!scope.closed&&<CorrectionPanel state={scope} id={last.id} profile/>}
    {last && !last.reviewed_at ? <p role="status">طلب تعديل الملف قيد المراجعة. تظل بياناتك الحالية ظاهرة لحين الاعتماد.</p> :
  <form action={requestProfileChange} className="soft-card grid gap-3 p-4">
    <h2 className="font-bold">طلب تحديث الملف المهني</h2>
    {last && <p>{last.approved ? "اعتمدت الإدارة آخر تعديل." : "أعيد الطلب للتعديل · " + last.reason}</p>}
    <RequiredProgress profile/>
    <EducationalName />
    <label>صورة الملف للمراجعة (حتى 750 كيلوبايت)<input className="field" name="photo" type="file" accept="image/jpeg,image/png,image/webp"/></label>
    <label>منهجية التدريس (اختياري)<textarea name="method" maxLength={1200} className="field"/></label>
    <label>سنوات الخبرة الجديدة (اختياري)<input type="number" className="field" name="years" min={0} max={32767} step={1}/></label>
    <label>رقم التواصل<input className="field" type="tel" name="phone" defaultValue={current?.data?.onboarding_details?.phone??""} required pattern="[+]?[0-9]{8,15}" dir="ltr" autoComplete="tel" /></label>
    <label>المؤهل<input className="field" name="qualification" defaultValue={qualification ?? current?.data?.qualification ?? ""} required minLength={2} maxLength={160} /></label>
    <label>النبذة المهنية<textarea className="field min-h-32" name="bio" defaultValue={bio ?? current?.data?.bio ?? ""} required minLength={20} maxLength={1500} /></label>
    <button className="min-h-11 rounded-lg bg-primary px-3 font-semibold text-primary-foreground">إرسال التعديلات للإدارة</button>
  </form>}</>;
}

export async function ProfileReviewQueue({query}:{query:DirectoryQuery}) {
  if(!(await getAccount())?.roles.includes("admin")) return null;
  const db=await sessionClient();
  const {rows,...data}=await directoryPage("reviews",query);
  const changes=rows.length?await db?.from("teacher_profile_changes")
    .select("id,bio,phone,qualification,teacher_id,educational_name,years,teaching_method")
    .is("reviewed_at",null).in("id",rows.map(row=>row.id)):null;
  const teacherIds=changes?.data?.map(c=>c.teacher_id)??[];
  const [profiles,accounts]=await Promise.all([linkedProfiles(teacherIds),teacherIds.length?db?.from("profiles").select("user_id,status").in("user_id",teacherIds):null]);
  const entries=await Promise.all(rows.map(async person=>{
    const row=changes?.data?.find(item=>item.id===person.id);
    if(!row){data.error=true;return {...person,details:null}}
    const scope=await correctionState(row.id,true);
    const status=accounts?.data?.find(account=>account.user_id===row.teacher_id)?.status;
    return {...person,complete:profiles.get(row.teacher_id)?.complete,badge:(status==="active"?"حساب نشط · ":status==="disabled"?"حساب موقوف · ":"")+"تعديل الملف قيد المراجعة",details:<>
     {scope&&<CorrectionPanel state={scope} id={row.id} admin profile/>}
     <ProfileDecisionForm action={decideProfileChange.bind(null,row.id)}>
      <p>معرف المدرس · <bdi>{row.teacher_id}</bdi></p>
      {row.educational_name && <p>الاسم التعليمي المقترح · {row.educational_name}</p>}
      {row.years != null && <p>سنوات الخبرة المقترحة · {row.years}</p>}
      <ProfilePhotoProposal id={row.id}/><p>{row.teaching_method}</p>
      <p>{row.qualification} · <WhatsAppPhone phone={row.phone}/></p><p>{row.bio}</p>
      <label>سبب الرفض عند إعادة الطلب<input className="field" name="reason" maxLength={500} /></label>
      <div className="flex gap-3">
        <button className="min-h-11 px-3 font-bold text-primary" disabled={!!scope&&openTargets(scope).length>0} name="decision" value="approve">اعتماد التعديل</button>
        <button className="min-h-11 px-3 font-bold text-destructive" name="decision" value="reject">إعادة للتعديل</button>
      </div>
    </ProfileDecisionForm></>};
  }));
  return <section className="min-w-0 space-y-3">
    <h2 className="font-bold">طلبات تعديل الملفات المهنية</h2>
    <AdminDataTable tab="reviews" data={data} entries={entries}/>
  </section>;
}

async function ProfilePhotoProposal({id}:{id:string}){
 const result=await (await sessionClient())?.rpc("intro_review_photo",{p_id:id});
 if(!result?.data)return null;
 return <Image unoptimized width={120} height={120} alt="الصورة المقترحة" src={"data:image/webp;base64,"+result.data}/>;
}
import Image from "next/image";
