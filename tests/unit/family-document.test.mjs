import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const origin = "https://family.example";
const id = crypto.randomUUID(), previous = crypto.randomUUID();
const endpoint = origin + "/api/family-document";
const url = endpoint + "?request=" + id + "&previous=" + previous;

function fixture(role, history = [], commit = { data: true }, record = null) {
  const uploads = [], removed = [], downloads = [];
  const storage = { from(name) {
    assert.equal(name, "portal-private");
    return {
      upload: async key => { uploads.push(key); return {}; },
      download: async key => { downloads.push(key); return {data:new Blob(["proof"])}; },
      remove: async keys => removed.push(...keys),
    };
  }};
  const server = {
    getAccount: async () => role && ({roles:[role],user:{id:"caller"}}),
    ownerClient: () => ({ storage, rpc: async (name,args) => {
      assert.equal(name,"family_evidence_commit");
      assert.deepEqual(args,{p_actor:"caller",p_request:id,p_previous:previous,p_key:uploads.at(-1)});
      return commit;
    }}),
    sessionClient: () => ({rpc: async name => ({data:name==="family_evidence_history"?history:record})}),
  };
  function compile(path) {
    const source = readFileSync(new URL("../../src/"+path+".ts",import.meta.url),"utf8");
    const code = ts.transpileModule(source,{compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,
    }}).outputText;
    const exports = {};
    Function("exports","require","process",code)(exports, name => {
      if (name==="server-only") return {};
      if (name.endsWith("/server")) return server;
      return compile(name.replace(/^@\//,""));
    },{env:{LIVESCHOOL_WEB_ORIGIN:origin}});
    return exports;
  }
  return {handle:compile("features/enrollments/family-document-handler").handleFamilyDocument,uploads,removed,downloads};
}

async function request(data="%PDF-1.7\nexample\n%%EOF",site=origin) {
  const body=new FormData();
  body.append("file",new Blob([data],{type:"application/pdf"}),"proof.pdf");
  const req=new Request(url,{method:"POST",body,headers:{origin:site}});
  req.headers.set("content-length",String((await req.clone().arrayBuffer()).byteLength));
  return req;
}
const current=[{request:id,id:previous,stage:"required",current_step:true}];

test("family upload blocks foreign origin, unrelated requests and mismatched signatures before storage",async()=>{
  const parent=fixture("parent",current);
  assert.equal((await parent.handle(await request(undefined,"https://other.example"))).status,403);
  assert.equal((await parent.handle(await request("This is not a PDF document"))).status,415);
  assert.equal((await fixture("parent").handle(await request())).status,403);
  assert.deepEqual(parent.uploads,[]);
});

test("family upload compensates only an explicit rejection, preserving uncertain commits",async()=>{
  for(const result of [{data:true},{data:false},{error:{message:"unknown"}}]){
    const f=fixture("parent",current,result);
    assert.equal((await f.handle(await request())).status,result.data?204:409);
    assert.equal(f.uploads.length,1);
    assert.ok(f.uploads[0].startsWith("family/"+id+"/"));
    assert.deepEqual(f.removed,result.data===false?f.uploads:[]);
  }
});

test("family downloads require an admin and authorized document key, and prohibit caching",async()=>{
  const key="family/"+id+"/"+previous+".pdf";
  for(const [role,value,expected] of [["parent",key,403],["admin",null,403],["admin",key,200]]){
    const f=fixture(role,[],{},value);
    const res=await f.handle(new Request(endpoint+"?document="+id,{method:"POST",headers:{origin}}));
    assert.equal(res.status,expected);
    assert.match(res.headers.get("cache-control"),/no-store/);
    assert.deepEqual(f.downloads,expected===200?[key]:[]);
  }
});
