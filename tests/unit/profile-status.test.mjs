import test from "node:test";
import assert from "node:assert/strict";
import {profileStatus,reviewProgress} from "../../src/features/teachers/profile-status.ts";

const teacher={full_name:"Sample Teacher",subject_id:"math",qualification:"Degree",experience_years:0,
 bio:"Example teacher biography",onboarding_details:{phone:"01000000000",governorate:"Cairo",grades:["1"],approach:"Example method"}};
const intake={identity:true,agreement:true,verified:true};

test("legacy verified intake and actual activation count without inventing review decisions",()=>{
 const status=profileStatus(teacher,intake,true);
 assert.equal(status.complete,true);
 const progress=reviewProgress([],status);
 assert.equal(progress.count,5);
 assert.deepEqual(progress.decisions,Array(5).fill(undefined));
});
test("active account alone cannot replace missing documents or agreement",()=>{
 const state=profileStatus(teacher,{identity:false,agreement:false,verified:false},true);
 assert.equal(state.complete,false);
 assert.equal(reviewProgress([],state).count,3);
 assert.match(state.missing[2],/الهوية/);
 assert.match(state.missing[3],/الاتفاقية/);
});
test("missing required evidence removes the badge independently of amendment review",()=>{
 for(const key of Object.keys(intake))assert.equal(profileStatus(teacher,{...intake,[key]:false},true).complete,false);
 for(const key of Object.keys(teacher))assert.equal(profileStatus({...teacher,[key]:undefined},intake,true).complete,false);
 assert.equal(profileStatus(teacher,intake,false).complete,false);
});
test("pending application counts the newest decision per step and excludes preliminary acceptance",()=>{
 const events=[{step:1,event_id:1,decision:"approved"},{step:1,event_id:3,decision:"information"},{step:0,event_id:2,decision:"accepted"}];
 assert.equal(reviewProgress(events).count,0);
 assert.equal(reviewProgress(events,profileStatus(teacher,intake,true)).count,5);
});
