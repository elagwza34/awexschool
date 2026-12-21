import { redirect } from "next/navigation";
import { AuthCard } from "@/features/auth/auth-card";
import { signOut } from "@/features/auth/account-actions";
import { GoogleAccountSetup } from "@/features/auth/google-account-setup";
import { googleConfig } from "@/features/auth/google-config";
import { verifiedGoogleIdentity } from "@/features/auth/google-flow";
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
  const [subjects, stages, grades]=await Promise.all([
    db.from("subjects").select("id,name,category,active,grade_subjects(grade_id,school_system,branch,academic_year)").eq("active",true).order("position").order("name"),
    db.from("stages").select("id,name").order("position"),
    db.from("grades").select("id,name,stage_id").order("stage_id").order("position"),
  ]);
  return <GoogleAccountSetup subjects={subjects.data??[]} grades={grades.data??[]} stages={stages.data??[]} en={en} intent={intent} invalid={message==="invalid"}
    name={name} email={user.email??""} terms={config.terms} privacy={config.privacy}/>;
}
