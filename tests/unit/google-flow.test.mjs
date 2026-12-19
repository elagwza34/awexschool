import test from "node:test";
import assert from "node:assert/strict";
import {readFlow,sealFlow,verifiedGoogleIdentity,googleDestination} from "../../src/features/auth/google-flow.ts";

const secret="test-only-key";
const flow={intent:"teacher_applicant",en:true,expires:Date.now()+600000,verifier:{"ls-google-code-verifier":"fixture"}};
test("Google PKCE cookies retain the intended channel and expire, reject tampering and wrong keys",()=>{
  const cookie=sealFlow(flow,secret);
  assert.deepEqual(readFlow(cookie,secret),flow);
  for(const value of ["",cookie+"0",cookie+".extra","x."+cookie.split(".")[1],sealFlow({...flow,expires:1},secret),sealFlow({...flow,intent:"admin"},secret)]){
    assert.equal(readFlow(value,secret),null);
  }
  assert.equal(readFlow(cookie,"wrong"),null);
});
test("Google confirmation requires a matching verified identity, never user metadata",()=>{
  const account={email:"case@example.test",email_confirmed_at:"today",user_metadata:{email_verified:true,role:"teacher"}};
  assert.equal(verifiedGoogleIdentity(account),false);
  const valid={...account,identities:[{provider:"google",identity_data:{email:"Case@example.test",email_verified:true}}]};
  assert.equal(verifiedGoogleIdentity(valid),true);
  assert.equal(verifiedGoogleIdentity({...valid,email_confirmed_at:null}),false);
  assert.equal(verifiedGoogleIdentity({...valid,email:"different@example.test"}),false);
  valid.identities[0].identity_data.email_verified=false;
  assert.equal(verifiedGoogleIdentity(valid),false);
});
test("Google applicant states cannot enter teacher tools before approval",()=>{
  for(const state of ["pending","rejected"]) assert.equal(googleDestination(state,"teacher_applicant"),"/account");
  assert.equal(googleDestination("applicant","login"),"/teachers/apply");
  assert.equal(googleDestination("existing","teacher_applicant"),"/teachers/apply");
  assert.equal(googleDestination("teacher","login"),"/teacher");
});
test("Google onboarding preserves learner selection and existing accounts keep their dashboard",()=>{
  for(const intent of ["student","parent","teacher_applicant","register","login"]){
    assert.equal(googleDestination("incomplete",intent,true),"/account/google?intent="+intent+"&lang=en");
  }
  assert.equal(googleDestination("existing","parent"),"/account?from=login");
  for(const value of [null,"admin","denied","https://example.test","//example.test"]) assert.equal(googleDestination(value,"login"),null);
});
