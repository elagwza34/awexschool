import {test} from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {changeLabel,evaluationStatus} from "../../src/features/remedial-classes/evaluation.ts";
import {sealDestination,openDestination} from "../../src/features/finance/destination-seal.ts";

test("sealed destination bound to teacher, request and channel",()=>{
 const key=randomBytes(32),r={id:"a",teacher:"b",channel:"bank",suffix:"1234"};
 const ciphertext=sealDestination(key,r,"fixture-1234");
 assert.equal(openDestination(key,r,ciphertext),"fixture-1234");
 assert.notEqual(ciphertext,sealDestination(key,r,"fixture-1234"));
 for(const field of Object.keys(r))assert.throws(()=>openDestination(key,{...r,[field]:"other"},ciphertext));
 assert.throws(()=>openDestination(randomBytes(32),r,ciphertext));
});
test("remedial comparison distinguishes a real zero, missing, unpublished and unequal scales",()=>{
 const step={attempt:"a",submitted:"now",graded:true,score:0,maximum:5,released:1};
 assert.equal(evaluationStatus(null),"لم يبدأ");
 assert.match(evaluationStatus(step),/0 من 5/);
 const row={initial:step,final:{...step,score:2},difference:40};
 assert.match(changeLabel(row),/40 نقطة/);
 for(const final of [null,{...step,released:null},{...step,maximum:4},{...step,score:null}])
   assert.equal(changeLabel({...row,final}),"المقارنة غير متاحة");
});
