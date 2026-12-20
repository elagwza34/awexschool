import {test} from "node:test";
import assert from "node:assert/strict";
import {studentNavigation} from "../../src/features/auth/student-sections.ts";
import {attendanceSummary} from "../../src/features/attendance/student-summary.ts";

test("student V2 has exactly twelve unique sections and no additional financial or notification tab",()=>{
  assert.equal(new Set(studentNavigation.map(s=>s.href)).size,12);
  assert.deepEqual(studentNavigation.map(s=>s.id),["overview","courses","groups","remedial","sessions","attendance","assignments","progress","chat","help","booking","account"]);
  assert.equal(studentNavigation.at(-1).href,"/account?portal=student");
  assert.equal(studentNavigation.find(s=>s.id==="chat").href,"/messages");
});
test("student percentage includes late attendance and excludes unresolved and excused rows",()=>{
  assert.deepEqual(attendanceSummary(["present","late","absent","excused","unrecorded"].map(status=>({status}))),
    {present:1,late:1,absent:1,excused:1,percent:"66.7%"});
});
test("student percentage without a denominator is unavailable",()=>{
  assert.equal(attendanceSummary([{status:"excused"}]).percent,"غير متاح");
  assert.equal(attendanceSummary([]).percent,"غير متاح");
});
