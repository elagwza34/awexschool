import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { googleConfig,flowCookie } from "@/features/auth/google-config";
import { readFlow,googleDestination,verifiedGoogleIdentity } from "@/features/auth/google-flow";
import { clearSignupVerification } from "@/features/auth/signup-verification";
import { googlePkce } from "@/lib/supabase/google-pkce";
import { sessionClient } from "@/lib/supabase/server";

export async function GET(request:Request){
  const config=googleConfig();
  if(!config) return new Response(null,{status:404});
  const jar=await cookies();
  const flow=readFlow(jar.get(flowCookie)?.value??"",config.secret);
  jar.delete(flowCookie);
  const go=(path:string)=>{
    const response=NextResponse.redirect(new URL(path,config.origin),303);
    response.headers.set("Cache-Control","private, no-store");
    response.headers.set("Referrer-Policy","no-referrer");
    return response;
  };
  const back=flow?.intent==="teacher_applicant"?"/teachers/apply":flow&&flow.intent!=="login"?"/register":"/login";
  const fail=(cancel=false)=>go(back+"?message="+(cancel?"google-cancel":"google-error")+(flow?.en?"&lang=en":""));
  const query=new URL(request.url).searchParams;
  if(!flow||query.has("error")||query.has("error_code")) return fail(query.get("error")==="access_denied");
  const code=query.get("code");
  if(!code||code.length>2048||query.getAll("code").length!==1||query.has("next")||query.has("redirect_to")) return fail();
  try{
    const client=googlePkce(flow.verifier);
    if(!client) return fail();
    const {data,error}=await client.auth.exchangeCodeForSession(code);
    if(error||!data.session) return fail();
    const {data:{user}}=await client.auth.getUser(data.session.access_token);
    const state=user&&user.id===data.session.user.id&&verifiedGoogleIdentity(user)
      ?await client.rpc("google_account_state"):null;
    const destination=state&&!state.error?googleDestination(state.data,flow.intent,flow.en):null;
    if(!destination){
      await client.auth.signOut({scope:"local"});
      return fail();
    }
    const db=await sessionClient(true);
    const result=await db?.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
    if(!result?.data.session||result.error) return fail();
    await clearSignupVerification();
    return go(destination);
  }catch{return fail();}
}
