import assert from "node:assert/strict";
import test from "node:test";
import {financialOperations} from "../../src/features/finance/operations.ts";
import {egpMinor} from "../../src/features/finance/money.ts";

test("admin defines ordinary fixed session fees without a rate or revenue input",()=>{
  const agreement=financialOperations.find(op=>op.name==="finance_agreement");
  assert.deepEqual(agreement.roles,["admin"]);
  assert.deepEqual(agreement.fields.map(field=>field.key),[
    "p_course","p_group","p_teacher","p_fixed","p_start","p_end","p_reason"
  ]);
});
test("fixed amounts preserve exact minor units across display including adjustments",()=>{
  assert.equal(egpMinor("1234"),"12.34 EGP");
  assert.equal(egpMinor("-1"),"-0.01 EGP");
  assert.equal(egpMinor("9007199254740993"),"90071992547409.93 EGP");
  assert.throws(()=>egpMinor("1234.5"));
});
