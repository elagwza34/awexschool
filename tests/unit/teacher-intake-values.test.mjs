import test from "node:test";
import assert from "node:assert/strict";
import {intakeDetails,draftValues,teacherDates,teacherInputError} from "../../src/features/teachers/intake-values.ts";
function application(){
  const form=new FormData();
  for(const [k,v] of Object.entries({country:"مصر",governorate:"الجيزة",city:"الدقي",birth:"1999-07-01",subject:"math",phone:"01000000000"}))form.set(k,v);
  return form;
}
test("only one subject, with or without forged additional fields",()=>{
  const form=application();
  assert.deepEqual(intakeDetails(form).additional,[]);
  form.append("subject","science");assert.equal(intakeDetails(form),null);
  form.set("subject","math");form.set("extraSubject","science");assert.equal(intakeDetails(form),null);
  form.delete("extraSubject");form.set("extraGrades:science","s1");assert.equal(intakeDetails(form),null);
});
test("40 inclusive, 41 excluded, with leap-day boundaries",()=>{
  const form=application();
  form.set("birth","1985-12-20");
  assert.equal(teacherInputError(form,"2026-12-19"),"");
  assert.match(teacherInputError(form,"2026-12-20"),/٤٠/);
  assert.equal(teacherDates("2024-02-29").earliest,"1983-03-01");
  assert.equal(teacherDates("2025-02-28").earliest,"1984-02-29");
  form.delete("birth");assert.equal(intakeDetails(form),null);
});
test("phone and city constraints also apply to manually submitted forms",()=>{
  const form=application();
  for(const phone of ["+966512345678","0123456789123","0123 45678","abcdefgh","1234567"]){
    form.set("phone",phone);assert.equal(intakeDetails(form),null);
  }
  form.set("phone","966512345678");assert.ok(intakeDetails(form));
  form.set("country","السعودية");assert.equal(intakeDetails(form),null);
  form.set("governorate","الرياض");assert.equal(intakeDetails(form),null);
  form.set("city","الخرج");assert.ok(intakeDetails(form));
  form.set("city","other");assert.equal(intakeDetails(form),null);
  form.set("otherCity","حريملاء");assert.equal(intakeDetails(form).city,"حريملاء");
});
test("birth, language and availability reject impossible or incomplete values",()=>{
  for(const [key,value] of [["birth","2010-02-30"],["birth","3000-10-01"],["language","invalid"],["start1","08:00"]]){
    const data=application();data.set(key,value);assert.equal(intakeDetails(data),null);
  }
  const data=application();data.set("start1","18:00");data.set("end1","17:30");
  assert.equal(intakeDetails(data),null);data.set("end1","19:00");assert.equal(intakeDetails(data).availability.length,1);
});
test("draft excludes credentials, consent, identity, attachments and payout data",()=>{
  const data=new FormData();
  for(const key of ["phone","pass","consent","national","destination","actor","kind","cv","photo","role"])data.set(key,"test");
  assert.deepEqual(draftValues(data),{phone:["test"]});
});
