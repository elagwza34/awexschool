import test from "node:test";
import assert from "node:assert/strict";
import { attendanceRate, minute, dailySchedule, outstanding, money, localDate, groupContext, groupSchedule, reportPeriod } from "../../src/features/teachers/workspace.ts";

test("Cairo report windows include the selected last day and reject invalid ranges",()=>{
  const now=new Date("2026-07-10T21:20:00Z");
  assert.deepEqual(reportPeriod(undefined,undefined,now),{start:"2026-06-12",end:"2026-07-11",until:"2026-07-12"});
  assert.equal(reportPeriod("2024-02-29","2024-02-29",now).until,"2024-03-01");
  assert.equal(reportPeriod("2026-01-01","2026-04-03",now).until,"2026-04-04");
  for(const pair of [["2026-01-01","2026-04-04"],["2026-02-29","2026-03-03"],["2026-07-10","2026-07-12"],["2026-01-02","2026-01-01"],["2026-01-01",undefined]])
    assert.equal(reportPeriod(...pair,now),null);
});

test("scope teaching activities by stable group id even for duplicate names",()=>{
  const groups=["a","b"].map(id=>({id,name:"Math",member_count:0}));
  const rows=["a","b",null,undefined].map(group_id=>({group_id,service:"Math"}));
  const data={groups,tasks:rows,exams:rows,sessions:rows};
  const selected=groupContext(data,"b");
  assert.deepEqual(selected.groups,[groups[1]]);
  for(const field of ["tasks","exams","sessions"]) assert.deepEqual(selected[field],[rows[1]]);
  assert.equal(groupContext(data,"other"),null);
  assert.equal(groupContext({...data,groups:[{id:"a"}]},"a"),null);
  assert.equal(groupSchedule(groups[0]),"الموعد غير محدد");
  assert.equal(groupSchedule({weekday:7,starts_at_local:"13:30:00",timezone:"Africa/Cairo"}),"الأحد · 13:30 · بتوقيت القاهرة");
});

test("late counts, unavailable is distinct from zero attendance",()=>{
  assert.equal(attendanceRate({present:1,late:2,absent:1,excused:7}),"75%");
  assert.equal(attendanceRate({present:0,late:0,absent:0}),"غير متاح");
  assert.equal(attendanceRate({present:0,late:0,absent:2}),"0%");
});
test("Cairo summer and winter boundaries and strict times",()=>{
  assert.equal(localDate("2026-07-10T21:20:00Z"),"2026-07-11");
  assert.equal(localDate("2026-12-10T21:20:00Z"),"2026-12-10");
  assert.equal(minute("24:00"),-1);
  assert.equal(minute("08:60"),-1);
  assert.equal(minute("23:59"),1439);
});
test("do not promote cancelled or ended sessions",()=>{
  const row={starts_at:"2026-11-01T12:00:00Z",ends_at:"2026-11-01T13:00:00Z",status:"scheduled"};
  const plan=dailySchedule([{...row,status:"cancelled"},row],new Date(row.ends_at));
  assert.equal(plan.next,undefined);
  assert.equal(plan.today.length,1);
});
test("approved unpaid balance remains exact above safe integer",()=>{
  const row={amount:"9007199254740993",approved:"date"};
  assert.equal(money(outstanding([row,{...row,paid:"date"},{...row,approved:null}])),"90071992547409.93 ج.م");
});
