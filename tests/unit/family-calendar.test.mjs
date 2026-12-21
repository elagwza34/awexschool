import test from "node:test";
import assert from "node:assert/strict";
import {scheduleIcs} from "../../src/features/reporting/schedule-ics.ts";

const slot={id:"12345678-1234-4234-a234-123456789012",start:"2026-12-20T17:00:00+02:00",end:"2026-12-20T18:00:00+02:00",cancelled:true};
test("family calendar uses exact UTC instants and excludes meeting and identity fields",()=>{
  const text=scheduleIcs([{...slot,title:"https://hidden",student:"private-name",url:"https://hidden"}]);
  assert.match(text,/DTSTART:20261220T150000Z\r\nDTEND:20261220T160000Z/);
  assert.match(text,/STATUS:CANCELLED/);
  assert.doesNotMatch(text,/https:|private-name|URL:/);
});
test("invalid slot cannot append arbitrary calendar properties",()=>{
  assert.throws(()=>scheduleIcs([{...slot,id:slot.id+"\r\nURL:bad"}]));
  assert.throws(()=>scheduleIcs([{...slot,end:slot.start}]));
});

import {chooseFamily,familyOverlap} from "../../src/features/reporting/family-calendar.ts";

test("calendar rejects mixed, duplicate, revoked and partially unauthorized selections",()=>{
  const ids=["a","b","c"];
  assert.deepEqual(chooseFamily(ids,undefined,["a","c"]),["a","c"]);
  assert.deepEqual(chooseFamily(ids,undefined,["a","d"]),[]);
  assert.deepEqual(chooseFamily(ids,"a","b"),[]);
  assert.deepEqual(chooseFamily(ids,undefined,["a","a"]),[]);
  assert.deepEqual(chooseFamily(ids,["a","b"],undefined),[]);
  assert.deepEqual(chooseFamily(ids,undefined,undefined),ids);
});

test("family overlap distinguishes siblings from same-child conflicts and excludes cancellations",()=>{
  const a={...slot,cancelled:false,children:["a"]};
  const b={...a,children:["b"]};
  assert.equal(familyOverlap([a,b]),true);
  assert.equal(familyOverlap([a,a]),false);
  assert.equal(familyOverlap([a,{...b,cancelled:true}]),false);
  assert.equal(familyOverlap([a,{...b,start:a.end,end:"2026-12-20T19:00:00+02:00"}]),false);
  assert.equal(familyOverlap([{...a,children:["a","b"]}]),true);
});
