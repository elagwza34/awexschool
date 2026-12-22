import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const directory = new URL("../docs/parent-dashboard-v2/", import.meta.url);
const table = (name, pattern) => readFileSync(new URL(name, directory), "utf8")
  .split(/\r?\n/).map(line => line.split("|").map(cell => cell.trim())).filter(row => pattern.test(row[1]));
const cases = table("17_FINAL_ACCEPTANCE_MATRIX.md", /^PA-/);
const rules = table("16_FINAL_BUSINESS_RULE_MATRIX.md", /^P[DX]-/);
const approved = table("LiveSchool_Parent_Dashboard_Specification_V2.0.md", /^PA-/);
const baseline = new Set("01-02 01-04 04-01 09-03 02-01 02-03 02-04 03-04 04-02 06-02 06-03 06-04 07-01 07-02 07-04 08-02 08-04 08-05 10-01 12-05"
  .split(" ").map(id => "PA-"+id));
for (const [rows, count] of [[cases,68],[approved,68],[rules,144]]) {
  assert.equal(rows.length,count);
  assert.equal(new Set(rows.map(row=>row[1])).size,count);
}
const statuses = new Set(["PASS_LIVE","PASS_ISOLATED","PARTIAL","FAIL","NOT_TESTED","BLOCKED_EXTERNAL"]);
const workflows = { A:"identity and family", B:"education and reports", C:"exceptions and approvals", D:"commerce", E:"communication and support", X:"cross-dashboard" };
const backlog=[];
for (const row of cases) {
  const [,id,title,setup,expected,linked,status,evidence,gap,source,db,permission,test,live,copy,next,,result,group,classification,implementation,deployment,isolated,production] = row;
  assert.deepEqual(approved.find(r=>r[1]===id)?.slice(1,5),row.slice(1,5),id);
  assert.ok(statuses.has(status) && copy===status,id);
  if (baseline.has(id)) {
    assert.ok(status.startsWith("PASS_"),id);
    continue;
  }
  const workflow = id.startsWith("PA-X") ? "X" : group[0];
  assert.ok(workflows[workflow] && setup && expected && next && classification,id);
  assert.ok(implementation && deployment && statuses.has(isolated) && statuses.has(production),id);
  backlog.push({implementation,deployment,isolated,production,workflow,id,title,setup,expected,linked,status,classification,gap,next,source,db,permission,test,evidence,result,live});
}
assert.equal(backlog.length,48);
const filter = process.argv.find(a=>a.startsWith("--group="))?.slice(8);
if (filter!==undefined) assert.ok(Object.hasOwn(workflows,filter));
for (const [key,title] of Object.entries(workflows)) {
  if (filter && key!==filter) continue;
  const selected=backlog.filter(row=>row.workflow===key);
  console.log(key,title,selected.length);
  if (!process.argv.includes("--summary")) for (const row of selected) console.log(JSON.stringify(row));
}
// Shared seed and revocation checks are indivisible. Never infer a scenario pass from a process exit.
if (process.argv.includes("--run")) {
  const run=(exe,args)=>{
    const child=spawnSync(exe,args,{stdio:"inherit",cwd:new URL("../",import.meta.url)});
    if (child.error) throw child.error;
    if (child.status!==0) process.exit(child.status??1);
  };
  run("powershell.exe",["-NoProfile","-File","scripts/test-native-contracts.ps1","-FixturePort","56477","-ConnectedOnly","-CaptureCatalog"]);
  run(process.execPath,["node_modules/@playwright/test/cli.js","test","--config=playwright.teacher-guest.config.ts","--reporter=list"]);
}
