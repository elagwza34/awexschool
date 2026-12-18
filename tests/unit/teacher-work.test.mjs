import assert from "node:assert/strict";
import test from "node:test";
import { teacherSections } from "../../src/dashboards/teacher/components/teacher-navigation.ts";
import { statementMonth, statementTotals, statementCsv } from "../../src/features/finance/teacher-statement.ts";
import { lessonForTeacher,teacherSessions } from "../../src/features/sessions/teacher-sessions.ts";

test("teacher portal has twelve distinct destinations",()=>{
  assert.deepEqual(teacherSections.map(s=>s.label),["الرئيسية","مقرراتي","مجموعاتي","فصول التقوية","الجدول والحصص","الحضور والغياب","الاختبارات والواجبات","تقدم الطلاب","المستحقات","المحادثات","المساعدة","حسابي"]);
  assert.equal(new Set(teacherSections.map(s=>s.href)).size,12);
});
test("available excludes paid and reserved earnings and CSV quotes spreadsheet formulas",()=>{
  const entries=[{amount:"100",course:"=formula"},{amount:"9007199254740993",approved:"today"},
    {amount:"300",approved:"today",reserved:"today",payout:"300"},
    {amount:"400",paid:"today",reserved:"today",payout:"400"}];
  assert.deepEqual(statementTotals(entries),{pending:100n,available:9007199254740993n,reserved:300n,paid:400n});
  assert.equal(statementTotals([{paid:"today",payout:null}]),null);
  assert.match(statementCsv(entries),/"'=formula"/);
});
test("Cairo monthly movements use the original approval and do not double count later refunds",()=>{
  const entries=[{amount:"700",approved:"2026-11-30T22:10:00Z",adjustments:[
    {at:"2026-12-01T13:00:00Z",before:"1000",after:"700"}]},
    {amount:"120",approved:"2026-11-01T02:00:00Z",paid:"2026-12-01T08:00:00Z",payout:"120"}];
  assert.deepEqual(statementMonth(entries,new Date("2026-12-17T12:00:00Z")),{approved:1000n,paid:120n,adjustments:-300n});
});
test("teacher meeting controls stay closed before start and on other teachers' sessions",()=>{
  const row={id:"abc",status:"scheduled",teacher_id:"a",starts_at:"2026-12-17T09:00Z",ends_at:"2026-12-17T10:00Z"};
  assert.equal(lessonForTeacher(row,{id:"a"},new Date("2026-12-17T08:59:59Z")).joinPath,undefined);
  assert.equal(lessonForTeacher(row,{id:"b"},new Date(row.starts_at)),null);
});
test("historical status and group filters remain intersected with the current teacher",async()=>{
  for(const filter of ["completed","cancelled"]){
    const calls=[];
    const db={overrideTypes:()=>({data:[]})};
    for(const op of ["from","select","eq","range","order"]) db[op]=(...args)=>{if(op==="eq")calls.push(args);return db;};
    await teacherSessions(db,{id:"t"},{page:1,group:"g",filter},new Date());
    assert.deepEqual(calls,[["teacher_id","t"],["group_id","g"],["status",filter]]);
  }
});
