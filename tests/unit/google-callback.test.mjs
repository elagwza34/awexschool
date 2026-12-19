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
  "@/lib/supabase/server":"export async function sessionClient(){if(!globalThis.googleDb)throw Error('unexpected session write');return globalThis.googleDb}",
};
registerHooks({resolve(name,context,next){
  if(Object.hasOwn(fixture,name)) return {shortCircuit:true,url:"data:text/javascript,"+encodeURIComponent(fixture[name])};
  if(name==="@/features/auth/google-flow") return {shortCircuit:true,url:new URL("../../src/features/auth/google-flow.ts",import.meta.url).href};
  return next(name,context);
}});
const {GET,POST}=await import("../../src/app/account/google/callback/route.ts");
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

for(const scenario of ["foreign","expired","malformed","nonce mismatch","denied","unverified","teacher","parent","teacher_applicant","forged role"]){
  test("Google Identity Services: "+scenario,async()=>{
    const origin="https://school.example";
    const raw="a".repeat(64);
    const user={id:"actor",email:"user@example.test",email_confirmed_at:"now",identities:[
      {provider:"google",identity_data:{email:"user@example.test",email_verified:scenario!=="unverified"}}
    ]};
    let consumed=false,revoked=false,writes=0,exchange;
    const value=sealFlow({intent:"register",en:false,expires:Date.now()+(scenario==="expired"?-1:60000),verifier:{raw}},"fixture");
    const attempt="1".repeat(24);
    const key="test-gis-"+attempt;
    globalThis.googleJar={get:name=>name===key&&!consumed?{value}:undefined,delete:name=>{consumed=name===key;}};
    globalThis.googleClient={auth:{
      signInWithIdToken:async options=>{
        exchange=options;
        return scenario==="nonce mismatch"?{error:{}}:{data:{session:{user,access_token:"access",refresh_token:"refresh"}}};
      },
      getUser:async()=>({data:{user}}),signOut:async()=>{revoked=true;}
    },rpc:async()=>({data:["teacher","denied"].includes(scenario)?scenario:"incomplete"})};
    globalThis.googleDb={auth:{setSession:async()=>{writes++;return {data:{session:{user}}};}}};
    const request=()=>new Request(origin+"/account/google/callback",{
      method:"POST",headers:{origin:scenario==="foreign"?"https://other.example":origin,"content-type":"application/json","x-google-attempt":attempt},
      body:JSON.stringify({credential:scenario==="malformed"?"bad":"test.token.signature",kind:["parent","teacher_applicant"].includes(scenario)?scenario:"admin"})
    });
    const other=request();
    other.headers.set("x-google-attempt","2".repeat(24));
    assert.equal((await POST(other)).status,scenario==="foreign"?403:400);
    assert.equal(consumed,false);
    assert.equal(exchange,undefined);
    const result=await POST(request());
    const target=({teacher:"/teacher",parent:"/account/google?intent=parent",teacher_applicant:"/account/google?intent=teacher_applicant","forged role":"/account/google?intent=register"})[scenario];
    assert.equal(result.status,target?200:scenario==="foreign"?403:400);
    assert.equal(consumed,scenario!=="foreign");
    assert.equal(revoked,["denied","unverified"].includes(scenario));
    if(["foreign","expired","malformed"].includes(scenario)) assert.equal(exchange,undefined);
    else assert.deepEqual(exchange,{provider:"google",nonce:raw,token:"test.token.signature"});
    if(target){
      assert.deepEqual(await result.json(),{path:target});
      assert.equal((await POST(request())).status,400);
    }
    assert.equal(writes,target?1:0);
    delete globalThis.googleDb;
  });
}
