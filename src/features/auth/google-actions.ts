"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { authConfig,sessionClient } from "@/lib/supabase/server";
import { googlePkce } from "@/lib/supabase/google-pkce";
import { flowCookie,googleConfig } from "./google-config";
import { intents,sealFlow,verifiedGoogleIdentity,type GoogleIntent } from "./google-flow";
import { validRegistrationPhone } from "./registration";

export async function beginGoogle(intent:GoogleIntent,en:boolean){
  const config=googleConfig();
  const auth=authConfig();
  if(!config||!auth||!intents.includes(intent)||typeof en!=="boolean"||(await headers()).get("origin")!==config.origin) return null;
  const jar=await cookies();
  const verifier:Record<string,string>={};
  const client=googlePkce(verifier);
  if(!client) return null;
  const {data,error}=await client.auth.signInWithOAuth({provider:"google",options:{
    redirectTo:config.origin+"/account/google/callback",skipBrowserRedirect:true,
    scopes:"openid email profile",queryParams:{prompt:"select_account"}
  }});
  if(error||!data.url||!Object.keys(verifier).length) return null;
  const url=new URL(data.url);
  if(url.origin!==new URL(auth.url).origin||url.pathname!=="/auth/v1/authorize"||!url.searchParams.get("code_challenge")) return null;
  const value=sealFlow({intent,en,verifier,expires:Date.now()+600000},config.secret);
  if(value.length>3900) return null;
  jar.set(flowCookie,value,{httpOnly:true,secure:config.origin.startsWith("https:"),sameSite:"lax",path:"/",maxAge:600});
  return url.href;
}

export async function completeGoogle(form:FormData){
  const db=await sessionClient(true);
  const config=googleConfig();
  const en=form.get("lang")==="en";
  const user=(await db?.auth.getUser())?.data.user;
  if(!config||!db||!user||!verifiedGoogleIdentity(user)) redirect("/account");
  const kind=String(form.get("kind"));
  const phone=String(form.get("phone")??"").trim();
  const name=String(form.get("name")??"").trim();
  const failure="/account/google?message=invalid"+(en?"&lang=en":"");
  if(!["teacher_applicant","student","parent"].includes(kind)||!validRegistrationPhone(phone)||
    name.length<2||name.length>100||form.get("consent")!=="yes") redirect(failure);
  const result=await db.rpc("finish_google_registration",{p_kind:kind,p_name:name,p_phone:phone,p_consent:true});
  if(result.error||result.data!==true) redirect(failure);
  redirect(kind==="teacher_applicant"?"/teachers/apply":"/account?from=login");
}
