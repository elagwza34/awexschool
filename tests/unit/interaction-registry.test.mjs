import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {inspect,inventory,reconcile,summary} from "../../scripts/interaction-registry.mjs";

const scan=jsx=>inspect("demo.tsx","const ui=<>"+jsx+"</>");
test("flag inert buttons, broken destinations, missing forms and empty events",()=>{
  const result=scan('<button>Save</button><a href="#">Open</a><Link href="/missing-route-synthetic" /><form><button>Save</button></form><button onClick={()=>{}}>Edit</button>');
  assert.deepEqual(result.issues.map(i=>i.reason),["no visible button binding","empty target","unknown static route","missing submission target","empty onClick"]);
});
test("retain disabled controls, actual anchors, implicit searches and dialog triggers",()=>{
  const result=scan('<button disabled>Save</button><a href="#panel">Open</a><form><input name="query"/><button>Search</button></form><DialogTrigger><Button>Open</Button></DialogTrigger>');
  assert.equal(result.controls.length,7);
  assert.deepEqual(result.issues,[]);
});
test("shared sites count once and carry separate role evidence",()=>{
  const row={key:"key",status:"PARTIAL",group:"A",observedRoles:["parent","student"]};
  const result=summary([row]);
  assert.equal(result.overall.PARTIAL,1);
  assert.equal(result.roles.parent.PARTIAL,1);
  assert.equal(result.roles.student.PARTIAL,1);
  assert.throws(()=>summary([row,row]));
});
test("registry covers the dashboard graph and rejects source drift",()=>{
  const data=JSON.parse(readFileSync(inventory,"utf8"));
  const {issues,changed,missing,additions}=reconcile(data);
  assert.deepEqual([...issues,...changed,...missing,...additions],[]);
  for(const row of data.rows){
    assert.match(row.key,/^LSI-\d{4,}$/);
    assert.match(row.group,/^[A-H]$/);
    assert.ok(row.contract.locator.includes(row.key));
  }
});
test("flag literal busy states and success-only submit handlers for review",()=>{
  const {issues}=scan('<form onSubmit={()=>toast.success("ok")}><button aria-busy={true}>submit</button></form>');
  assert.deepEqual(issues.map(i=>i.reason),["success without submission","constant busy state"]);
});
