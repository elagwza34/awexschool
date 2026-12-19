import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { googleConfig,flowCookie } from "@/features/auth/google-config";
import { readFlow,googleDestination,verifiedGoogleIdentity } from "@/features/auth/google-flow";
import { clearSignupVerification } from "@/features/auth/signup-verification";
import { googlePkce } from "@/lib/supabase/google-pkce";
import { sessionClient } from "@/lib/supabase/server";

export async function GET(request:Request){
  return exchange(request,false);
}

export async function POST(request:Request){
  return exchange(request,true);
}

async function exchange(request:Request,direct:boolean){
  const config=googleConfig();
  if(!config) return new Response(null,{status:404});
  if(direct&&(request.headers.get("origin")!==config.origin||
    request.headers.get("content-type")!=="application/json"||
    Number(request.headers.get("content-length"))>16384)) return new Response(null,{status:403});
  const jar=await cookies();
  const attemptId=request.headers.get("x-google-attempt");
  if(direct&&attemptId!==null&&!/^[a-f0-9]{24}$/.test(attemptId)) return new Response(null,{status:400});
  // Accept the previous deployment's unscoped cookie until outstanding attempts expire.
  const key=direct?flowCookie+"-gis"+(attemptId?"-"+attemptId:""):flowCookie;
  const flow=readFlow(jar.get(key)?.value??"",config.secret);
  jar.delete(key);
  const go=(path:string)=>{
    if(direct) return Response.json({path},{headers:{"Cache-Control":"private, no-store"}});
    const response=NextResponse.redirect(new URL(path,config.origin),303);
    response.headers.set("Cache-Control","private, no-store");
    response.headers.set("Referrer-Policy","no-referrer");
    return response;
  };
  const back=flow?.intent==="teacher_applicant"?"/teachers/apply":flow&&flow.intent!=="login"?"/register":"/login";
  const fail=(cancel=false)=>direct?new Response(null,{status:400}):go(back+"?message="+(cancel?"google-cancel":"google-error")+(flow?.en?"&lang=en":""));
  const query=new URL(request.url).searchParams;
  if(!flow||query.has("error")||query.has("error_code")) return fail(query.get("error")==="access_denied");
  const code=query.get("code");
  if(!direct&&(!code||code.length>2048||query.getAll("code").length!==1||query.has("next")||query.has("redirect_to"))) return fail();
  try{
    let intent=flow.intent;
    let token="";
    if(direct){
      if(query.size||!/^[a-f0-9]{64}$/.test(flow.verifier.raw)) return fail();
      const body=await request.json();
      if(typeof body?.credential!=="string"||body.credential.length>12000||
        !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(body.credential)) return fail();
      token=body.credential;
      if(intent==="register"&&(body.kind==="student"||body.kind==="parent"||body.kind==="teacher_applicant")) intent=body.kind;
    }
    const client=googlePkce(direct?{}:flow.verifier);
    if(!client) return fail();
    const {data,error}=direct
      ?await client.auth.signInWithIdToken({provider:"google",token,nonce:flow.verifier.raw})
      :await client.auth.exchangeCodeForSession(code!);
    if(error||!data.session) return fail();
    const {data:{user}}=await client.auth.getUser(data.session.access_token);
    const state=user&&user.id===data.session.user.id&&verifiedGoogleIdentity(user)
      ?await client.rpc("google_account_state"):null;
    const destination=state&&!state.error?googleDestination(state.data,intent,flow.en):null;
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
