import {registerHooks} from "node:module";
import assert from "node:assert/strict";
import test from "node:test";
import {sealFlow} from "../../src/features/auth/google-flow.ts";

const fixture={
  "next/headers":"export async function cookies(){return globalThis.googleJar}",
  "next/server":"export class NextResponse {static redirect(url,status){return new Response(null,{status,headers:{location:url.href}})}}",
  "@/features/auth/google-config":"export const flowCookie='test';export function googleConfig(){return {origin:'https://school.example',secret:'fixture'}}",
  "@/features/auth/signup-verification":"export async function clearSignupVerification(){}",
  "@/lib/supabase/google-pkce":"export function googlePkce(){return globalThis.googleClient}",
  "@/lib/supabase/server":"export async function sessionClient(){throw Error('unexpected session write')}",
};
registerHooks({resolve(name,context,next){
  if(Object.hasOwn(fixture,name)) return {shortCircuit:true,url:"data:text/javascript,"+encodeURIComponent(fixture[name])};
  if(name==="@/features/auth/google-flow") return {shortCircuit:true,url:new URL("../../src/features/auth/google-flow.ts",import.meta.url).href};
  return next(name,context);
}});
const {GET}=await import("../../src/app/account/google/callback/route.ts");
for(const query of ["code=expired","code=a&code=b","code=a&next=//evil.example","code=a&redirect_to=https://evil.example","error=access_denied","code=blocked"]){
  test("Google callback rejects "+query.split("=")[0]+" without copying untrusted parameters",async()=>{
    let consumed=false,exchanges=0,revoked=false;
    const user={id:"actor",email:"user@example.test",email_confirmed_at:"now",identities:[{provider:"google",identity_data:{email:"user@example.test",email_verified:true}}]};
    globalThis.googleJar={get:()=>({value:sealFlow({intent:"login",en:false,expires:Date.now()+60000,verifier:{}},"fixture")}),delete:()=>{consumed=true;}};
    globalThis.googleClient={auth:{
      exchangeCodeForSession:async code=>{exchanges++;return code==="expired"?{error:{}}:{data:{session:{user}}};},
      getUser:async()=>({data:{user}}),signOut:async()=>{revoked=true;}
    },rpc:async()=>({data:"denied"})};
    const response=await GET(new Request("https://evil.example/account/google/callback?"+query));
    assert.equal(response.status,303);
    assert.equal(response.headers.get("location"),"https://school.example/login?message="+(query.startsWith("error")?"google-cancel":"google-error"));
    assert.equal(response.headers.get("referrer-policy"),"no-referrer");
    assert.equal(consumed,true);
    assert.equal(exchanges,["code=expired","code=blocked"].includes(query)?1:0);
    assert.equal(revoked,query==="code=blocked");
  });
}
