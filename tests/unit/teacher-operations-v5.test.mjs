import {test} from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {sessionPhase,earningTotals} from "../../src/features/teachers/workspace.ts";
test("balances use immutable historical payouts, with no double counting",()=>{
 const a={amount:"9007199254740993",approved:"today"};
 assert.deepEqual(earningTotals([a,{...a,paid:"today",payout:"1200"},{amount:"1"},{...a,reserved:"today",payout:"300"}]),
  {pending:1n,available:9007199254740993n,reserved:300n,paid:1200n});
});
import {followupReasons} from "../../src/features/teachers/followup.ts";

const start="2026-12-18T12:00:00Z", end="2026-12-18T13:00:00Z";
test("teacher join window includes exactly fifteen minutes before the lesson",()=>{
 const s={status:"scheduled",starts_at:start,ends_at:end};
 for(const [ms,label] of [[-900001,"مجدولة"],[-900000,"موعد الانضمام متاح"],[0,"جارية"],[3600000,"بانتظار إثبات انتهاء الحصة"]])
   assert.equal(sessionPhase(s,Date.parse(start)+ms),label);
 assert.equal(sessionPhase({...s,status:"cancelled"},Date.parse(start)),"ملغاة");
});
test("no default risk; incomplete attendance does not imply absence; late is present",()=>{
 const row={present:1,late:2,absent:1,eligible:4,due:2,submitted:1,grades:[{score:4,maximum:10,title:"Exam"}]};
 assert.deepEqual(followupReasons(row,{}),[]);
 assert.deepEqual(followupReasons(row,{attendance:75}),[]);
 assert.deepEqual(followupReasons({...row,eligible:5},{attendance:99}),[]);
 assert.equal(followupReasons({...row,eligible:5,excused:1},{attendance:76}).length,1);
 assert.deepEqual(followupReasons({...row,eligible:5,excused:1},{attendance:75}),[]);
 assert.deepEqual(followupReasons({...row,eligible:1,excused:1,present:0,late:0,absent:0},{attendance:75}),[]);
 assert.equal(followupReasons(row,{attendance:76,exam:50,homework:51}).length,3);
});
const hooks=registerHooks({resolve(name,ctx,next){
 if(name==="server-only"||name==="./provider-sync")
  return {shortCircuit:true,url:"data:text/javascript,export const token=async()=>'',meetingHost=()=> 'fixture'"};
 return next(name,ctx);
}});
const {pullArtifacts}=await import("../../src/features/integrations/meetings/artifacts.ts");
hooks.deregister();
const source={remote:"meeting",start,end,link:"https://meet.google.com/abc-defg-hij"};
test("mock Zoom pages give stable retry ids and exclude IDs outside the interval",async t=>{
 const row={id:"verified",join_time:start,leave_time:end};
 t.mock.method(globalThis,"fetch",async url=>Response.json(url.searchParams.has("next_page_token")?
  {participants:[row]}:{participants:[{...row,join_time:end},row],next_page_token:"p"}));
 const {events}=await pullArtifacts({...source,provider:"zoom"},false);
 assert.equal(events.length,2);
 assert.equal(events[0].id,events[1].id);
});
test("mock Meet ignores anonymous attendees",async t=>{
 const rows=[{conferenceRecords:[{name:"conferenceRecords/a",startTime:start,endTime:end}]},
  {participants:[{name:"conferenceRecords/a/participants/anon",anonymousUser:{displayName:"Guest"}}]}];
 t.mock.method(globalThis,"fetch",async()=>Response.json(rows.shift()));
 assert.deepEqual(await pullArtifacts({...source,provider:"google"},false),{events:[],files:[]});
});
test("mock Graph rejects cross-origin continuation before fetching",async t=>{
 const calls=t.mock.method(globalThis,"fetch",async()=>Response.json({value:[],"@odata.nextLink":"https://example.org/next"}));
 await assert.rejects(pullArtifacts({...source,provider:"teams"},false),/pagination/);
 assert.equal(calls.mock.callCount(),1);
});
