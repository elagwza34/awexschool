import test from "node:test";
import assert from "node:assert/strict";
import {intakeDetails,draftValues} from "../../src/features/teachers/intake-values.ts";
test("additional subjects need a separate grade set and cannot repeat the primary",()=>{
  const form=new FormData();
  form.set("subject","math");form.append("grades","p1");form.append("extraSubject","science");
  assert.equal(intakeDetails(form),null);
  form.append("extraGrades:science","s1");
  assert.deepEqual(intakeDetails(form).additional,[{subject:"science",grades:["s1"]}]);
  form.set("extraSubject","math");form.append("extraGrades:math","p1");
  assert.equal(intakeDetails(form),null);
});
test("birth, language and availability reject impossible or incomplete values",()=>{
  for(const [key,value] of [["birth","2010-02-30"],["birth","3000-10-01"],["language","invalid"],["start1","08:00"]]){
    const data=new FormData();data.set(key,value);assert.equal(intakeDetails(data),null);
  }
  const data=new FormData();data.set("start1","18:00");data.set("end1","17:30");
  assert.equal(intakeDetails(data),null);data.set("end1","19:00");assert.equal(intakeDetails(data).availability.length,1);
});
test("draft excludes credentials, consent, identity, attachments and payout data",()=>{
  const data=new FormData();
  for(const key of ["phone","pass","consent","national","destination","actor","kind","cv","photo","role"])data.set(key,"test");
  assert.deepEqual(draftValues(data),{phone:["test"]});
});
