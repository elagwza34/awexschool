import test from "node:test";
import assert from "node:assert/strict";
import {completeValue,currentTarget,openTargets,requiredFields,targetFields} from "../../src/features/teachers/correction-model.ts";

test("required fields distinguish zero experience, missing grades, an invalid phone and optional public updates",()=>{
 const original={fullName:"QA Teacher",phone:"01000000000",qualification:"Teaching",governorate:"Giza",experience:0,bio:"Long enough test biography",approach:"Worked examples",subject:"math",grades:["one"]};
 assert.deepEqual(requiredFields(false,original).filter(k=>!completeValue(k,original[k])),[]);
 assert.equal(completeValue("phone","123"),false);
 assert.equal(completeValue("grades",[]),false);
 assert.equal(completeValue("official","two words"),false);
 assert.equal(completeValue("qualification"," "),false);
 assert.deepEqual(requiredFields(true,{}),["phone","qualification","bio"]);
 assert.equal(requiredFields(false,{...original,birth:null}).includes("city"),true);
});

test("unrelated approval survives section resubmission and re-request",()=>{
 const state={values:{phone:"01000000000",qualification:"Degree",experience:0},groups:{academic:["qualification","experience"]},
  history:[{id:4,target:"academic",fields:["qualification","experience"],decision:"changes"},
   {id:3,target:"academic",fields:["qualification","experience"],decision:"resubmitted"},
   {id:2,target:"phone",fields:["phone"],decision:"approved"},
   {id:1,target:"academic",fields:["qualification","experience"],decision:"changes"}]};
 assert.deepEqual(targetFields(state,"academic"),["qualification","experience"]);
 assert.deepEqual(targetFields(state,"__proto__"),[]);
 assert.equal(currentTarget(state,"phone").decision,"approved");
 assert.equal(currentTarget(state,"experience").id,4);
 assert.deepEqual(openTargets(state).map(e=>e.id),[4]);
 state.history.unshift({...state.history[0],id:5,decision:"approved"});
 assert.deepEqual(openTargets(state),[]);
});
