import {test} from "node:test";
import assert from "node:assert/strict";
import {studentIndicator} from "../../src/features/reporting/student-indicator.ts";
const policy={revision:1,enabled:true,attendance:60,lessons:40,risk_below:70,minimum_coverage:90};
const periods=[{present:10,late:2,absent:2,excused:1,pending:1}];
const courses=[{completed_lessons:2,total_lessons:5},{completed_lessons:2,total_lessons:5}];
test("SD-08-04 uses approved components and the underlying denominators",()=>{
  assert.deepEqual(studentIndicator(policy,courses,periods),{score:67.43,needsSupport:true});
  assert.deepEqual(studentIndicator({...policy,attendance:0,lessons:100,risk_below:40},courses,null),{score:40,needsSupport:false});
});
test("SD-08-04 does not fabricate a score for disabled, missing or incomplete sources",()=>{
  for(const override of [{enabled:false},{lessons:80},{minimum_coverage:95}])
    assert.equal(studentIndicator({...policy,...override},courses,periods),null);
  assert.equal(studentIndicator(policy,null,periods),null);
  assert.equal(studentIndicator(policy,courses,[]),null);
});
