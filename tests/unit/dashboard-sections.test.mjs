import test from "node:test";
import assert from "node:assert/strict";
import {dashboardSections} from "../../src/features/auth/dashboard-sections.ts";

function items(role,url,roles=[role]){
  const {pathname,searchParams,hash}=new URL(url,"https://school.example");
  return dashboardSections(pathname,role,roles,pathname,searchParams,hash);
}
const selected=rows=>rows.find(r=>r.active);
test("directory defaults, nested application links and notification fragments",()=>{
  const teachers=selected(items("admin","/admin/people?tab=teacher&view=reviews#videos"));
  assert.equal(selected(teachers.children).href,"/admin/people?tab=teacher&view=reviews");
  assert.equal(selected(selected(items("admin","/admin/people")).children).href,"/admin/people?tab=student&view=accounts");
  for(const track of ["arabic","languages"]){
    const catalog=items("admin","/admin/catalog?track="+track+"&course=x");
    assert.equal(selected(catalog).label,"المقررات");
    assert.equal(catalog.some(item=>item.children||item.href.includes("track=")),false);
    assert.equal(catalog.length,4);
  }
  assert.equal(selected(items("admin","/admin/schedule?tab=sessions")).label,"إدارة الحصص");
});
test("staff, payer and exam permissions",()=>{
  const keys=(role,url)=>items(role,url).map(t=>new URL(t.href,"https://school.example").searchParams.get("tab"));
  assert.deepEqual(keys("support","/finance"),[]);
  assert.deepEqual(keys("parent","/finance"),["overview","orders"]);
  assert.deepEqual(keys("manager","/finance"),["overview","claims","reports"]);
  assert.deepEqual(keys("admin","/finance"),["overview","claims","reports","operations"]);
  assert.deepEqual(keys("customer_service","/finance"),["overview","claims"]);
  assert.deepEqual(keys("manager","/exam-management"),["overview","reports"]);
  assert.deepEqual(keys("admin","/exam-management"),["overview","exams","grading","reports","permissions"]);
  assert.deepEqual(items("admin","/admin/people",["support"]),[]);
  assert.deepEqual(items("applicant","/account/teacher?section=assignments"),[]);
});
test("section transitions keep relevant context without carrying unrelated query state",()=>{
  assert.equal(selected(items("admin","/admin/attendance?tab=reports&period=today&page=9")).href,"/admin/attendance?tab=reports&period=today&page=1");
  assert.equal(selected(items("manager","/finance?tab=reports&from=1&until=2&q=x")).href,"/finance?tab=reports&from=1&until=2");
  assert.equal(selected(items("admin","/exam-management?tab=grading&version=a&attempt=b&bank=c")).href,"/exam-management?tab=grading&version=a&attempt=b&bank=c");
  assert.equal(selected(items("teacher","/teacher/assignments?group=math#exams")).href,"/teacher/assignments?group=math#exams");
  assert.equal(selected(items("student","/account#payments")).label,"المدفوعات");
  assert.equal(selected(items("student","/student/courses?view=previous")).label,"السابقة");
});
