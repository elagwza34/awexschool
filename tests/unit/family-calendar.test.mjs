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
