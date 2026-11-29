import assert from "node:assert/strict";
import test from "node:test";
import { selectGuardianLearner } from "../../src/features/dashboards/guardian-context.ts";
const first={student_id:"first",profiles:{display_name:"First"}};
const second={student_id:"second",profiles:{display_name:"Second"}};

test("guardian context defaults only to a linked learner and rejects outside or repeated IDs", () => {
  assert.equal(selectGuardianLearner([second,first],undefined),first);
  assert.equal(selectGuardianLearner([first,second],"second"),second);
  for (const query of ["unknown",["first","second"],""]) assert.equal(selectGuardianLearner([first,second],query),null);
  assert.equal(selectGuardianLearner([],undefined),null);
});
