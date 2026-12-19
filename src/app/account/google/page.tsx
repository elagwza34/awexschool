import { redirect } from "next/navigation";
import { AuthCard } from "@/features/auth/auth-card";
import { signOut } from "@/features/auth/account-actions";
import { completeGoogle } from "@/features/auth/google-actions";
import { googleConfig } from "@/features/auth/google-config";
import { verifiedGoogleIdentity } from "@/features/auth/google-flow";
import { registrationPhonePattern } from "@/features/auth/registration";
import { sessionClient } from "@/lib/supabase/server";

export default async function GooglePage({searchParams}:{searchParams:Promise<{lang?:string;intent?:string;message?:string}>}){
  const config=googleConfig();
  const db=await sessionClient();
  const user=(await db?.auth.getUser())?.data.user;
  if(!config||!db||!user||!verifiedGoogleIdentity(user)) return <AuthCard title="تعذّر استكمال التسجيل"><form action={signOut}><button>تسجيل الخروج</button></form></AuthCard>;
  const state=await db.rpc("google_account_state");
  if(state.data!=="incomplete") redirect("/account");
  const {lang,intent,message}=await searchParams;
  const en=lang==="en";
  const identity=user.identities?.find(i=>i.provider==="google")?.identity_data;
  const name=typeof identity?.full_name==="string"?identity.full_name.slice(0,100):"";
  return <div lang={en?"en":"ar"} dir={en?"ltr":"rtl"}>
    <AuthCard title={en?"Complete your account":"استكمال بيانات الحساب"}>
      <p className="mb-4 break-words"><bdi>{user.email}</bdi></p>
      {message==="invalid"&&<p role="alert">{en?"Check the details and your consent.":"راجع البيانات والموافقة على الشروط."}</p>}
      <form action={completeGoogle} className="grid gap-4">
        <input type="hidden" name="lang" value={en?"en":"ar"}/>
        <label>{en?"Full name":"الاسم الكامل"}<input name="name" className="field" required minLength={2} maxLength={100} autoComplete="name" defaultValue={name}/></label>
        <label>{en?"Phone number":"رقم الهاتف"}<input name="phone" className="field" type="tel" dir="ltr" autoComplete="tel" maxLength={25} required pattern={registrationPhonePattern}/></label>
        <label>{en?"Account type":"نوع الحساب"}<select className="field" name="kind" required defaultValue={intent==="student"||intent==="parent"||intent==="teacher_applicant"?intent:""}>
          <option value="" disabled>{en?"Choose":"اختر نوع الحساب"}</option>
          <option value="student">{en?"Student":"طالب"}</option>
          <option value="parent">{en?"Parent":"ولي أمر"}</option>
          <option value="teacher_applicant">{en?"Teacher applicant (requires approval)":"متقدم للتدريس تحت مراجعة الإدارة"}</option>
        </select></label>
        <label><input type="checkbox" name="consent" value="yes" required/> {en?"I agree to the":"أوافق على"} <a className="underline" target="_blank" rel="noreferrer" href={config.terms}>{en?"terms":"الشروط"}</a> {en?"and":"و"} <a className="underline" target="_blank" rel="noreferrer" href={config.privacy}>{en?"privacy policy":"سياسة الخصوصية"}</a></label>
        <button className="min-h-11 rounded-lg bg-primary text-white">{en?"Continue":"متابعة"}</button>
      </form>
      <form action={signOut}><button className="mt-3 min-h-11 underline">{en?"Sign out":"تسجيل الخروج"}</button></form>
    </AuthCard>
  </div>;
}
