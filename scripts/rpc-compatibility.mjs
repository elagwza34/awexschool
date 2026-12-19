import { execFileSync } from "node:child_process";
import { readFileSync,writeFileSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript";
import { financialOperations } from "../src/features/finance/operations.ts";
const read=p=>readFileSync(p,"utf8").replace(/^\uFEFF/,"").replaceAll("\r","");
const dir="docs/teacher-dashboard-v2/08_SQL_HANDOFF/";
const legacy=new Set(read(dir+"74-rpc-consumers.csv").trim().split("\n").slice(1).map(l=>l.split(",")[0]));
const postflight=process.argv.includes("--postflight");
const prod=JSON.parse(read(postflight?"test-results/rpc-82.json":"test-results/rpc-production.json")).rows.map(x=>x.entry);
const live=prod.filter(x=>x.schema==="public");
const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:16000000});
const files=git("ls-files","src").trim().split("\n").filter(f=>/\.tsx?$/.test(f));
const config=ts.readConfigFile("tsconfig.json",ts.sys.readFile).config;
const options=ts.parseJsonConfigFileContent(config,ts.sys,process.cwd()).options;
const program=ts.createProgram(files,options);
const checker=program.getTypeChecker();
const imports=new Map(), calls=[], dynamic=[], original=new Set();
for(const file of files){
 const source=read(file);
 const ast=program.getSourceFile(file);
 const edges=[];
 imports.set(file,edges);
 function link(spec){
   if(!spec || !/^(?:@\/|\.)/.test(spec))return;
   const base=(spec.startsWith("@/")?"src/"+spec.slice(2):posix.join(posix.dirname(file),spec)).replace(/\.js$/,"");
   const next=["",".ts",".tsx","/index.ts","/index.tsx"].map(x=>base+x).find(x=>files.includes(x));
   if(next)edges.push(next);
 }
 function visit(n){
   if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n))link(n.moduleSpecifier?.text);
   if(ts.isCallExpression(n)){
     if(n.expression.kind===ts.SyntaxKind.ImportKeyword)link(n.arguments[0]?.text);
     if(ts.isPropertyAccessExpression(n.expression)&&n.expression.name.text==="rpc"){
       const [arg,obj]=n.arguments;
       const location=file+":"+(ast.getLineAndCharacterOfPosition(n.getStart()).line+1);
       const props=obj?checker.getPropertiesOfType(checker.getTypeAtLocation(obj)).map(p=>p.name):[];
       const keys=obj&&!props.length?null:props;
       // The conditional RPC name uses the same condition as its argument spread.
       const add=name=>calls.push({file,location,name,keys:keys?.filter(k=>
         !(name==="manage_class_session"&&k==="p_join_url")&&
         !(name==="submit_teacher_profile"&&["p_name","p_years"].includes(k)))??null});
       if(arg&&ts.isStringLiteralLike(arg))add(arg.text);
       else if(arg&&ts.isConditionalExpression(arg)&&[arg.whenTrue,arg.whenFalse].every(ts.isStringLiteralLike)){
         add(arg.whenTrue.text);add(arg.whenFalse.text);
       }else if(file==="src/features/finance/actions.ts"&&arg?.getText()==="operation.name"){
         for(const op of financialOperations)calls.push({file,location,name:op.name,keys:[
           ...op.fields.map(f=>f.key),...(op.name==="finance_agreement"?["p_mode","p_rate"]:[])]});
       }else dynamic.push([location,arg?.getText()]);
     }
   }
   ts.forEachChild(n,visit);
 }
 visit(ast);
 for(const m of source.matchAll(/\.rpc\([ \t]*["']([a-z_0-9]+)["']/g))original.add(m[1]);
}
const routes=new Map();
for(const start of files.filter(f=>/^src\/app\/(?:.*\/)?(page|layout|route)\.tsx?$/.test(f)||f==="src/proxy.ts")){
 const seen=new Set();
 const route=start.replace(/^src\/app/,"").replace(/\/\([^/]+\)/g,"").replace(/\/(page|route)\.tsx?$/,"").replace(/\/layout\.tsx?$/,"/*")||"/";
 function walk(file){
  if(seen.has(file))return;
  seen.add(file);
  if(!routes.has(file))routes.set(file,new Set());
  routes.get(file).add(route);
  for(const dep of imports.get(file)||[])walk(dep);
 }
 walk(start);
}
const names=[...new Set([...legacy,...calls.map(c=>c.name)])].sort();
const called=name=>calls.filter(x=>x.name===name);
const missing=name=>!live.some(f=>f.name===name);
const reachable=name=>called(name).some(c=>routes.has(c.file));
const count=set=>[set.length,set.filter(missing).length];
console.log({original:count([...original]),legacy:count([...legacy]),calls:count(names),active:count(names.filter(reachable)),unreachable:names.filter(n=>!reachable(n)),extra:names.filter(n=>!legacy.has(n)),dynamic});
if(process.argv.includes("--inspect"))process.exit(0);
const inputs=["transfer_race","status_checks","public_teacher_intake","editions_fixture","account_lifecycle"];
const fixtures=inputs.map(k=>read("test-results/rpc-"+k+".jsonl").trim().split("\n").map(l=>JSON.parse(l)));
const definitions=new Map();
for(const file of git("ls-files","supabase/migrations").trim().split("\n").filter(f=>f.endsWith(".sql"))){
  const version=file.split("/").pop().slice(0,14);
  for(const m of read(file).matchAll(/create\s+(?:or\s+replace\s+)?(?:function|table|view)\s+(?:if\s+not\s+exists\s+)?((?:public|liveschool_internal|finance|academic)\.\w+)/gi)){
    const key=m[1].toLowerCase();
    if(!definitions.has(key))definitions.set(key,new Set());
    definitions.get(key).add(version);
  }
}
const versions=key=>[...(definitions.get(key)||[])].join(";");
const unique=a=>[...new Set(a)].sort();
const csv=(file,rows)=>writeFileSync(dir+(postflight?file.replace(/^75-/,"82-"):file),rows.map(row=>row.map(v=>'"'+String(v??"").replaceAll('"','""')+'"').join(",")).join("\n")+"\n");
const fn=(db,name,schema="public")=>db.filter(x=>x.schema===schema&&x.name===name);
function fits(f,k){
  return k.every(x=>f.names.includes(x))&&f.names.slice(0,f.names.length-f.defaults).every(x=>k.includes(x));
}
const signature=f=>f.schema+"."+f.name+"("+f.args+") -> "+f.returns+" | "+f.roles.join("/")+" | "+(f.definer?"definer":"invoker");
if(dynamic.length||original.size!==legacy.size||[...legacy].some(n=>!original.has(n))){
 throw new Error("Review changed consumers or unresolved RPC expressions before regenerating the baseline");
}
const rows=[],problems=[];
for(const name of names){
 const use=called(name),actual=fn(prod,name);
 const fixture=fixtures.findIndex(db=>fn(db,name).length>0);
 // Earlier fixture snapshots include obsolete, private overloads.
 const target=fixture<0?[]:fn(fixtures[fixture],name).filter(f=>
   !postflight || !["prepare_remedial_pair","request_production"].includes(name) || f.roles.length>0);
 const aliases=prod.filter(x=>x.name===name&&x.schema!=="public").map(signature);
 const roots=unique(use.flatMap(c=>[...routes.get(c.file)||[]]));
 const state=!reachable(name)?"unreachable":!actual.length?"missing":!target.length?"no-fixture":
  target.some(f=>!actual.some(a=>a.args===f.args&&a.returns===f.returns))?"signature":
  target.some(f=>!actual.some(a=>a.args===f.args&&a.hash===f.hash&&a.definer===f.definer))?"definition":
  target.some(f=>!actual.some(a=>a.args===f.args&&a.roles.join()===f.roles.join()))?"grants":"matched";
 const known=use.filter(c=>c.keys);
 const candidates=postflight?actual:target.length?target:actual;
 const issues=known.filter(c=>!candidates.some(f=>fits(f,c.keys)));
 if(issues.length)problems.push([name,issues.map(c=>c.keys),(target.length?target:actual).map(t=>t.names)]);
 const refs=unique((target.length?target:actual).flatMap(f=>f.refs));
 rows.push([name,legacy.has(name)?"74":"additional",state,actual.map(signature).join(";"),aliases.join(";"),
 inputs[fixture],target.map(signature).join(";"),use.map(c=>c.location).join(";"),roots.join(";"),
 use.map(c=>c.keys?.join("+")??"?").join(";"),issues.length?"incompatible":known.length!==use.length?"partial":"matched",versions("public."+name),refs.join(";")]);
}
csv("75-call-compatibility.csv",[["rpc","inventory","state","production","other_schemas","fixture","candidate","calls","route_imports","argument_keys","argument_check","definition_versions","references"],...rows]);
console.log("states",Object.fromEntries(unique(rows.map(r=>r[2])).map(s=>[s,rows.filter(r=>r[2]===s).length])),
 "no fixture",rows.filter(r=>!r[6]).map(r=>r[0]),"issues",JSON.stringify(problems),"extra missing",names.filter(n=>!legacy.has(n)&&missing(n)));
const ruleGroups=[
 [/^teacher_workspace$/, "01 02 03 04 05 06 07 08","01 03 04 05 06"],
 [/remedial.*(booking|fee)|session_price|remedial_pair|remedial_evaluations|remedial_operations/,"04","03 07"],
 [/remedial/,"04","03"],
 [/attendance|excuse|session_marks/,"06","05"],
 [/recording|meeting|class_session|session_change|session_request|execution|teaching_session/,"05","04"],
 [/scores|reporting|progress|teacher_service_report|teacher_export|followup/,"08","05 06"],
 [/exam_|grading|homework|assignment|review_mark/,"07","06"],
 [/chat|thread|messag|held_file|portal_file/,"10","08"],
 [/service_|requester|resolution|ticket/,"11","09"],
 [/term|group_|learning_group|enrollment|booking|finance_(place|catalog|.*payment|learning|my_orders|.*offer|coupon)/,"03","01 02"],
 [/finance_|refund|earning|agreement|transfer|destination|instruction|production/,"09","07"],
 [/course|lesson|edition|material/,"02","01 10"],
 [/operation/,"11 12","09 10"],
 [/notification|announcement/,"G","09"],
 [/.*/,"12","10"]
];
const rules=read("docs/teacher-dashboard-v2/02_TD_IMPLEMENTATION_MATRIX.md").split("\n").filter(x=>x.startsWith("| TD-"));
const graph=new Map(), tables=new Map();
for(const db of [...fixtures,prod]){
 for(const t of db){
   if(t.relation){if(!tables.has(t.relation))tables.set(t.relation,t);continue;}
   const key=t.schema+"."+t.name;
   if(!graph.has(key))graph.set(key,db.filter(x=>x.schema===t.schema&&x.name===t.name));
 }
}
const sources=new Map(), edges=new Set();
function visitDependency(root,k){
 if(!sources.has(k))sources.set(k,new Set());
 if(sources.get(k).has(root))return;
 sources.get(k).add(root);
 for(const fn of graph.get(k)||[])for(const ref of fn.refs){
   edges.add(k+"|"+ref);
   visitDependency(root,ref);
 }
}
const journeys=[];
for(const [name,baseline,state,,,,,sites,roots] of rows){
 visitDependency(name,"public."+name);
 const [,screens,od]=ruleGroups.find(([pattern])=>pattern.test(name));
 const td=rules.filter(r=>r.split("|").at(-2)?.split(/[^a-z_0-9]+/).includes(name)).map(r=>r.split("|")[1].trim());
 const paths=roots.split(";");
 const roles=["admin","student","parent","teacher","manager","customer-service","support"].filter(role=>paths.some(path=>path==="/"+role||path.startsWith("/"+role+"/")));
 journeys.push([name,baseline,state==="missing"?"V2.1 missing":state==="matched"?"shared":"verify existing",screens,od.split(" ").map(i=>"OD-"+i).join(";"),td.join(";"),roles.join(";"),sites]);
}
csv("75-workflows.csv",[["rpc","inventory","classification","teacher_area","decision_scope","direct_TD_matches","importing_portals","consumers"],...journeys]);
csv("75-dependencies.csv",[["object","kind","defining_versions","candidate_acl_or_policy","production_acl_or_policy","consumers"],...Array.from(sources.keys()).sort().map(key=>{
 const acl=t=>t?"RLS="+t.rls+" "+t.policies.join(";"):"";
 const t=tables.get(key);
 const f=graph.get(key);
 const live=prod.filter(x=>x.schema+"."+x.name===key);
 return [key,t?"relation":f?"routine":"unresolved",versions(key),acl(t)||f?.map(signature).join(";"),acl(prod.find(x=>x.relation===key))||live.map(signature).join(";"),[...sources.get(key)].join(";")];
})]);
csv("75-dependency-edges.csv",[["caller","reference"],...[...edges].sort().map(x=>x.split("|"))]);
console.log("unresolved", [...sources.keys()].filter(k=>!graph.has(k)&&!tables.has(k)));
if(postflight){
 const keyOf=t=>t.relation||t.schema+"."+t.name;
 const absent=[...sources.keys()].filter(k=>!prod.some(t=>keyOf(t)===k));
 console.log("absent dependencies",absent);
 for(const state of ["missing","signature","definition","grants"])console.log(state,rows.filter(r=>r[2]===state).map(r=>r[0]).join(" "));
 if(absent.length||names.some(missing)||problems.length||rows.some(r=>r[10]!=="matched"))process.exitCode=1;
 process.exit(process.exitCode||0);
}
// The archive on Hostinger has no source SHA. Pin this comparison to Git only.
const base="4a558480e83f07ebb50316707cec20292f2fd93c";
const oldSource=git("grep","-F",".rpc",base,"--","src");
const prior=new Set([...oldSource.matchAll(/\.rpc\(\s*["']([a-z_0-9]+)["']/g)].map(m=>m[1]));
csv("75-prior-consumers.csv",[["rpc","main_literal","candidate_state","candidate_files"],
 ...unique([...prior,...names]).map(name=>[name,prior.has(name),rows.find(r=>r[0]===name)?.[2]??"prior-only",unique(called(name).map(c=>c.file)).join(";")])]);
const order=read(dir+"safety-order.csv").trim().split("\n").slice(1);
const scope=order.map(line=>{
 const [file,sequence,status]=line.split(",");
 const version=file.slice(0,14);
 const keys=unique([...sources.keys()].filter(k=>definitions.get(k)?.has(version)));
 const calls=keys.filter(k=>k.startsWith("public.")&&names.includes(k.slice(7))&&missing(k.slice(7)));
 const refs=unique(keys.flatMap(k=>(graph.get(k)||[]).flatMap(f=>f.refs))).filter(k=>!keys.includes(k));
 const action=status==="required"?"validate":status==="partial"?"delta only":"exclude replay";
 return [file,sequence,status,action,calls.join(";"),keys.join(";"),refs.join(";")];
});
csv("75-migration-scope.csv",[["file","prior_order","prior_status","review","absent_direct_rpc","related_definitions","external_references_in_fixture_graph"],...scope]);
const unmapped=names.filter(n=>missing(n)&&!scope.some(r=>r[4].split(";").includes("public."+n)));
console.log("missing without defining migration",unmapped);
if(unmapped.length||problems.length||rows.some(r=>r[10]!=="matched"))process.exitCode=1;
