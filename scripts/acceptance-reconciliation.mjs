import {readFileSync, writeFileSync, readdirSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";

const read = p => readFileSync(p,"utf8").replace(/^\uFEFF/,"").replaceAll("\r","");
const result = p => JSON.parse(read("test-results/"+p+".json"));
const dir = "docs/student-dashboard-v2/";
const ledger = result("current-ledger").rows[0].versions;
const files = JSON.parse(read(dir+"16_MIGRATION_DELTA.json")).filesWithoutLedgerVersion;
// Keep the historical comparison pinned. Later migrations have separate postflight checks.
const unrecorded=readdirSync("supabase/migrations").filter(f=>f.endsWith(".sql")&&!ledger.includes(f.split("_")[0])).sort();
assert.deepEqual(unrecorded.filter(f=>f<=files.at(-1)),files);
console.log("Outside historical comparison",unrecorded.filter(f=>f>files.at(-1)));
assert.equal(files.length,101);
const hash = s => createHash("md5").update(s).digest("hex");
function catalog(rows) {
  assert(rows.length>500);
  const map = new Map(rows.map(([type,name,value])=>[type+":"+name,value]));
  assert.equal(rows.length,map.size);
  return map;
}
const history = catalog(result("acceptance-history"));
const latest = catalog(result("acceptance-local"));
const live = catalog(result("acceptance-live").rows[0].fingerprints);
const names = [...new Set([...history.keys(),...latest.keys(),...live.keys()])];
const normalized = name => name.toLowerCase().replace(/^public\./,"").replaceAll('"',"");
const sql = files.map(f=>read("supabase/migrations/"+f));
const handoffs = new Map();
const path = "docs/teacher-dashboard-v2/08_SQL_HANDOFF/";
for(const f of readdirSync(path).filter(f=>/^82-.*-trial\.sql$/.test(f))){
  for(const section of read(path+f).split(/\$\w*\$/))handoffs.set(hash(section),f);
}
const details = files.map((file,index)=>{
  const base = index<24 ? history : latest;
  const evidence = {};
  function record(k) {
    evidence[k]=[base.get(k)??null,live.get(k)??null];
  }
  function table(name,full) {
    name=normalized(name);
    record("relation:"+name);
    for(const k of names) {
      const [type,id]=k.split(":");
      if(!id.startsWith(name+"."))continue;
      if(type==="table grant"||full&&["constraint","column","index","policy","trigger"].includes(type))record(k);
    }
    for(const k of names)if(k.startsWith("column grant:"+(name.includes(".")?name:"public."+name)+"."))record(k);
  }
  const bodies=[];
  const rest=sql[index].replace(/create\s+(?:or\s+replace\s+)?function\s+([\w.]+)\s*\([^;]*?\bas\s+(\$\w*\$)([\s\S]*?)\2\s*;/gi,
    (_,name,tag,body)=>{
      const prefix=normalized(name)+"(";
      const candidates=names.filter(k=>k.startsWith("body:"+prefix)).map(k=>k.slice(5));
      const digest=hash(body);
      const exact=candidates.filter(sig=>live.get("body:"+sig)===digest);
      const target=exact.length===1?exact:candidates;
      for(const sig of target)for(const type of ["function","execute","body"])record(type+":"+sig);
      bodies.push({name,digest,exact,candidates});
      return " ";
    }).replace(/--[^\n]*/g," ");
  for(const m of rest.matchAll(/\b(create|alter)\s+table\s+(?:if\s+(?:not\s+)?exists\s+)?([\w.]+)/gi))table(m[2],true);
  for(const m of rest.matchAll(/\b(?:grant|revoke)\s+[^;]+?\bon\s+(?!function\b|schema\b|sequence\b)(?:table\s+)?([\w.,\s]+?)\s+(?:to|from)\s+/gi))
    for(const t of m[1].split(","))if(/^[\w.]+$/.test(t.trim()))table(t.trim(),false);
  for(const m of rest.matchAll(/\bcreate\s+(?:unique\s+)?(index|policy|trigger)\s+(?:if not exists\s+)?("[^"]+"|[\w.]+)[^;]*?\bon\s+(?:only\s+)?([\w.]+)/gi)){
    const type=m[1].toLowerCase(),name=m[2].replaceAll('"',""),t=normalized(m[3]);
    record(t==="storage.objects"&&type==="policy"?"storage policy:"+name:type+":"+t+"."+name);
    if(t!=="storage.objects")table(t,false);
  }
  for(const m of rest.matchAll(/\b(?:grant|revoke)\b[^;]*?\bon\s+function\s+([^;]+?)\s+(?:to|from)\s+/gi)){
    for(const [,f] of m[1].matchAll(/([\w.]+)\s*\(/g)){
      const matches=names.filter(k=>k.startsWith("execute:"+normalized(f)+"("));
      for(const k of matches){record(k);record(k.replace("execute:","function:"))}
    }
  }
  const pairs=Object.entries(evidence);
  const same=pairs.filter(([, [x,y]])=>x!==null&&x===y).length;
  const deltas=pairs.filter(([, [x,y]])=>x!==y||x===null).map(([k])=>k);
  const other=rest.split(";").map(s=>s.trim()).filter(s=>s&&!/^(begin$|commit$|notify pgrst|set local (lock_timeout|statement_timeout)|(?:grant|revoke)\s+(?:execute|all)\s+on function\b)/i.test(s));
  const complete=bodies.length>0&&bodies.every(b=>b.exact.length===1)&&!deltas.length&&!other.length;
  const successor=bodies.map(b=>files.find((f,j)=>j>index&&sql[j].includes(b.name+"(")&&b.candidates.some(sig=>live.has("body:"+sig)&&sql[j].split(/\$\w*\$/).some(s=>hash(s)===live.get("body:"+sig)))));
  const replaced=bodies.length>0&&bodies.every((b,i)=>!b.exact.length&&successor[i]&&b.candidates.length===1)&&!other.length;
  const matchedPackages = Object.fromEntries(deltas.filter(k=>k.startsWith("body:")&&handoffs.has(live.get(k)))
    .map(k=>[k,handoffs.get(live.get(k))]));
  let status=complete?"equivalent":replaced?"superseded":same||bodies.some(b=>b.exact.length)?"partial":"unresolved";
  let impact = {
    equivalent:"مطابق في نطاق الأوامر المحددة، لا إعادة تنفيذ",
    superseded:"يتراجع تعريف أحدث عند الإعادة",
    partial:"تحقق جزئي، راجع الأوامر غير المغطاة وآثار البيانات قبل أي إعادة",
    unresolved:"لا يثبت المرجع المعزول أثر الملف، لا تعِد التنفيذ"
  }[status];
  if(status==="partial"&&deltas.length){
    impact = [...new Set(deltas.map(k=>k.split(":")[0]))].join(", ")+
      (Object.keys(matchedPackages).length?" — توجد أجسام مطابقة لحزمة 82":" — راجع فروق المرجع قبل تغيير الصلاحيات أو البنية");
  }
  if(file.endsWith("_disable_owner_bootstrap_rpc.sql")&&!names.some(k=>k.startsWith("execute:assign_owner_role(")&&live.has(k))){
    status="superseded";
    impact="دالة منح الدور المتقاعد غير موجودة بالإنتاج. لا تُعد إنشاءها لتطبيق سحب الصلاحية";
  }
  if(file.endsWith("_grant_assignment_delete_update.sql")){
    assert.equal(other.length,2);
    for(const t of ["course_assignments","course_assignment_submissions"])
      for(const op of ["DELETE","UPDATE"])assert.equal(live.get("table grant:"+t+".service_role."+op),String(t==="course_assignments"));
    assert.equal(live.get("column grant:public.course_assignment_submissions.feedback.service_role.UPDATE"),"true");
    status="superseded";
    impact="الترحيل 20261211120000 أبقى صلاحيات الواجب وقيّد تعديل التسليم بالتعليق وسحب حذفه. الإعادة توسع الصلاحيات";
  }
  if(file.endsWith("_remedial_request_privileges.sql")){
    assert.equal(live.get("relation:remedial_join_requests"),"r:true");
    for(const op of ["SELECT","INSERT","UPDATE","DELETE","TRUNCATE","TRIGGER","REFERENCES"])
      assert.equal(live.get("table grant:remedial_join_requests.authenticated."+op),String(["SELECT","INSERT","UPDATE"].includes(op)));
    status="equivalent";
    impact="تحققت شروط RLS وصلاحيات authenticated السبع. فروق service_role خارج نطاق هذا الملف";
  }
  assert(pairs.length);
  return {file,status,impact,reference:index<24?"history":"connected",same,deltas,bodies,matchedPackages,successor,otherStatements:other.length,evidence};
});
const counts=Object.groupBy(details,x=>x.status);
console.log(Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,v.length])));
console.log("Unmapped",details.filter(x=>!Object.keys(x.evidence).length).map(x=>x.file));
writeFileSync(dir+"17_MIGRATION_EVIDENCE.json",JSON.stringify(details,null,1)+"\n");
const header = "| ملف الترحيل | التصنيف | متطابق | مختلف أو بلا مرجع | الأثر |\n|---|---|---:|---:|---|";
const matrix=details.map(x=>"| "+[x.file,x.status,x.same,x.deltas.length,x.impact].join(" | ")+" |");
const report=dir+"15_FINAL_OPERATIONAL_MATRIX.md";
const marker="## مصفوفة ترحيلات R08";
writeFileSync(report,read(report).split(marker)[0].trimEnd()+"\n\n"+marker+"\n\n"+[header,...matrix].join("\n")+"\n");
