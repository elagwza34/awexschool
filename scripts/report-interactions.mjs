import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {inventory,summary,reconcile} from "./interaction-registry.mjs";
const read=p=>JSON.parse(readFileSync(p,"utf8"));
const matrix=read(inventory);
const dir="docs/functional-interaction-audit/";
const evidenceFile="phase2-evidence.json";
const data=read(dir+evidenceFile);
const {issues,additions,missing,changed}=reconcile(matrix);
assert.deepEqual([...issues,...additions,...missing,...changed],[]);
const roles=["admin","manager","teacher","student","parent","support","customer_service"];
// A new run may exercise additional paths. Losing a previously accepted assertion
// must fail CI even if the role's smoke test still finishes successfully.
if(process.argv.includes("--compare-run")){
  const fresh=roles.flatMap(role=>{
    const results=read("test-results/interaction-registry/"+role+".json");
    assert(results.length&&results.every(o=>o.role===role&&o.result!=="error"),role);
    return results;
  });
  const key=o=>JSON.stringify([o.key,o.role,o.check,o.path,o.target]);
  const current=new Set(fresh.filter(o=>o.result==="verified").map(key));
  const lost=data.checks.filter(o=>!matrix.navigationMigration?.retired.some(row=>row.key===o.key)&&o.result==="verified"&&!current.has(key(o)));
  assert.deepEqual(lost,[],"Some previously verified role and path assertions were lost: "+JSON.stringify(lost.slice(0,5)));
  console.log("Verified role and path assertions:",current.size);
}
const entries=new Map(matrix.rows.map(r=>[r.key,r]));
const checks=new Map();
for(const item of data.checks){
  if(matrix.navigationMigration?.retired.some(row=>row.key===item.key))continue;
  assert(entries.has(item.key)&&roles.includes(item.role));
  if(!checks.has(item.key))checks.set(item.key,[]);
  checks.get(item.key).push(item);
}
const mapping={
  219:["subject catalog admin filters","admin","opens the selected Mathematics record"],
  243:["subject catalog admin filters","admin","remove second draft association, one remains"],
  244:["subject catalog admin filters","admin","add second draft association"],
  464:["teacher drawer, group","teacher","GET filter preserves selected date in URL"],
  467:["teacher drawer, group","teacher","submit day filter with exact date"],
  903:["private bank preserves","teacher","expand and reopen bank after reload"],
  904:["private bank preserves","teacher","copy selected question and normalized answer into editor"],
  907:["teacher assessment editor","teacher","author scope and draft action visible on mobile"],
  1194:["PA-08-04","parent","attendance excluded from both exported formats"],
  1519:["teacher drawer, group","teacher","filter resets pagination and exposes group link"],
  624:["PA-03-01","parent","current plan details and protected media absence"],
  626:["PA-03-01","parent","active and historical rows restricted to selected child"],
  627:["PA-03-01","parent","table mode and row contents"],
  1523:["teacher drawer, group pagination","teacher","last group hidden before next page and present after click"]
};
for(const row of matrix.rows){
  const n=Number(row.key.slice(4));
  const runs=checks.get(row.key)??[];
  const verified=runs.filter(x=>x.result==="verified");
  const current=new Set(runs.map(x=>x.role));
  const titles=row.evidence.passedCases.filter(t=>data.chromium.includes(t));
  row.phase1Result??=row.observedResult;
  row.observedResult=row.phase1Result;
  row.status=row.phase1;
  const refs=[];
  if(runs.length)refs.push("tests/interaction-registry.ts");
  if(titles.length)refs.push("tests/portal-fixtures.ts");
  const manual=mapping[n];
  if(manual){
    const title=data.chromium.find(t=>t.startsWith(manual[0]));
    if(title){
      current.add(manual[1]);
      if(!titles.includes(title))titles.push(title);
      if(!refs.includes("tests/portal-fixtures.ts"))refs.push("tests/portal-fixtures.ts");
      verified.push({role:manual[1],check:manual[2]});
    }
  }
  const connected=n>=378&&n<=384&&data.service.every(k=>roles.includes(k))&&["support","customer_service"].every(k=>data.service.includes(k));
  if(connected){
    refs.push("tests/service-interaction.ts","tests/database/interaction-postflight.sql");
    row.group="C";
    row.contract.fixture="service_scope and technical_scope, assigned and unrelated request";
    row.contract.persistence=n===378?"new -> in-progress -> resolved, two status events":n<=381?"one reply and one reply event":"one escalation event and selected manager, denied to technical support";
    row.contract.expectedAction=n===378?"Change assigned request state":n<=381?"Validate and post reply":"Escalate assigned customer request";
    row.databaseEffect=row.contract.persistence;
    row.contract.backend="update_assigned_service_request";
    for(const role of data.service){
      current.add(role);
      verified.push({role,check:role==="support"&&n>=382?"control absent, empty targets and RPC denied":row.contract.persistence});
    }
  }
  row.contract.backend??=row.backendCandidates;
  row.contract.reference=refs.length?refs:row.phase1==="PASS_ISOLATED"?["tests/functional-interactions.ts"]:null;
  const tested=[...new Set(verified.map(x=>x.role))];
  const expected=[...new Set([...row.observedRoles,...current])];
  const remaining=expected.filter(role=>!tested.includes(role));
  const reasons=[...new Set(verified.map(x=>x.check))];
  const errors=runs.filter(x=>x.result==="error");
  const incompleteNav=row.evidence.navigation.some(link=>!verified.some(v=>v.role===link.role&&v.path===link.path&&v.target===link.href));
  const actionable=verified.length||errors.length||runs.some(o=>o.check.startsWith("native validation"));
  if(["NOT_TESTED","PARTIAL"].includes(row.phase1)&&actionable){
    row.status=verified.length&&!remaining.length&&!errors.length&&!incompleteNav?"PASS_ISOLATED":"PARTIAL";
    row.observedResult=reasons.join(", ")||"Constraint or incomplete probe only";
    row.environment=connected?"isolated PostgreSQL and loopback browser":"loopback synthetic";
  }
  if(row.phase1==="NOT_APPLICABLE")row.observedResult="No imports into the portal route graph. See "+row.component;
  row.phase2={roles:[...current],verifiedRoles:tested,missingObservedRoles:remaining,
    cases:titles,checks:reasons,source:runs.length||connected||titles.length?evidenceFile:null,
    deployment:"No authenticated live test",status:row.status};
}
const result=summary(matrix.rows);
result.roles=Object.fromEntries(roles.map(role=>{
 const rows=matrix.rows.filter(r=>r.observedRoles.includes(role)||r.phase2.roles.includes(role));
 const scoped=rows.map(r=>r.status==="PASS_ISOLATED"&&r.phase1!=="PASS_ISOLATED"&&!r.phase2.verifiedRoles.includes(role)?{...r,status:r.phase1}:r);
 return [role,summary(scoped).overall];
}));
result.before=summary(matrix.rows.map(r=>({...r,status:r.phase1}))).overall;
result.coverage=Object.fromEntries(["PARTIAL","NOT_TESTED"].map(status=>[status,summary(matrix.rows.filter(r=>r.phase1===status)).overall]));
matrix.phase2={application:data.application,summary:result};
const output=JSON.stringify(matrix,null,1)+"\n";
if(process.argv.includes("--write"))writeFileSync(inventory,output);
else assert.ok(readFileSync(inventory,"utf8").replaceAll("\r","")===output,"Regenerate after reviewing the new evidence with --write");
console.log(JSON.stringify(result,null,2));
