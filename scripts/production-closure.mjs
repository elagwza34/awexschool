import {readFileSync,writeFileSync,mkdirSync,readdirSync} from "node:fs";
import assert from "node:assert/strict";
const dir="docs/production-closure/";
mkdirSync(dir,{recursive:true});
const lines=p=>readFileSync(p,"utf8").split(/\r?\n/);
const table=(file,id)=>new Map(lines(file).filter(x=>x.startsWith("| "+id+"-")).map(x=>x.split("|").slice(1,-1).map(y=>y.trim())).map(([k,...v])=>[k,v]));
const teacher="docs/teacher-dashboard-v2/";
const student="docs/student-dashboard-v2/";
const cases=table(student+"15_FINAL_OPERATIONAL_MATRIX.md","SA");
const old=table(teacher+"16_FINAL_ACCEPTANCE_MATRIX.md","AT");
const more=table(teacher+"85_CONNECTED_OPERATIONAL_ACCEPTANCE.md","AT");
const td=table(teacher+"02_TD_IMPLEMENTATION_MATRIX.md","TD");
const source=teacher+"34_FINAL_BUSINESS_RULE_MATRIX.md";
const br=table(source,"BR");
const scope=table(source,"TD");
const sd=JSON.parse(lines(student+"matrix.json").join("\n")).filter(x=>x.implementation);
assert.deepEqual([cases.size,old.size,more.size,td.size,br.size,scope.size,sd.length],[44,33,33,129,165,129,129]);
const save=(name,value)=>writeFileSync(dir+name+".json",JSON.stringify(value,null,2)+"\n");
const statuses={"مقبول حيًا":"LIVE ACCEPTED","معزول فقط":"VERIFIED IN ISOLATION","جزئي":"PARTIALLY VERIFIED","محجوب خارجيًا":"EXTERNALLY BLOCKED"};
const groups=[
 ["Student Teacher Admin",1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,18,19,20,21,22,25,32,33,34,35,36,37],
 ["Student Parent Teacher Admin",17,23,24,26,27,28],
 ["Student Customer-Service Support Admin",29,30,31],
 ["Student Admin",38,40,41],["Student Parent Admin",39],["Student",42],["All",43],["Engineering",44]
];
const roles=[
 ["Teacher Admin",4,6,11,13,14,23,24,25,29,31,32],
 ["Admin",2],["Teacher Student Admin",1,3,5,7,8,9,10,12,15,16,17,18,19,20],
 ["Teacher Student Parent Admin",21,22,26,27,28],["Teacher Admin Support",30],["All",33]
];
const concurrency={7:"last seat",34:"duplicate receipt and replay"};
const negative={1:"guest and teacher denied student scope",14:"unowned conflict rejected",25:"unrelated peers denied",26:"foreign realtime channels refused",27:"report review denied",39:"same session lost report and profile access after unlink",40:"student cannot set MFA policy in isolated contract"};
const none="لم يثبت لهذه الحالة";
function role(ids,i){const found=ids.find(row=>row.includes(i));assert(found);return found[0]}
save("student-44",[...cases].map(([id,r])=>{
 const i=Number(id.slice(3));assert(statuses[r[0]]);
 return {id,requirement:r[1],implementation:r[3],status:statuses[r[0]],rolesInScope:role(groups,i),path:r[4],dependency:r[5],
 positiveOrAttempt:r[2],isolated:r[6],live:r[7],negative:negative[i]??none,
 persistence:i===39?"temporary link, then revoked and counted zero":none,
 browser:[1,3,39,40,42].includes(i)?(i===3?"fixture":i===39?"authenticated API, no approval UI":r[7]):none,
 concurrency:concurrency[i]??none,remaining:r[10],provider:r[8]};
}));
save("teacher-33",[...old].map(([id,r])=>{
 const i=Number(id.slice(3));const note=more.get(id);assert(note);
 return {id,requirement:note[0],implementation:r[3],rolesInScope:role(roles,i),
 status:"PARTIALLY VERIFIED",path:r[4],positiveOrAttempt:r[2],priorEvidence:note[1],
 negative:({1:"student blocked from admin",26:"unrelated peers denied",28:"foreign channel refused",32:"overlap denied"})[i]??none,
 persistence:i===32?"teacher availability saved and withdrawn":none,browser:i===33?"responsive shell only":none,
 concurrency:({2:"isolated last-admin contract",7:"isolated seat replay",25:"isolated settlement replay"})[i]??none,remaining:r[5]};
}));
save("rules-423",[
 ...[...br].map(([id,[coverage,decisions,contract]])=>({id,coverage,decisions,contract,source:"Master V1 §12"})),
 ...[...td].map(([id,[text,,path]])=>({id,text,path,coverage:scope.get(id)[0],decisions:scope.get(id)[1],contract:scope.get(id)[2]})),
 ...sd.map(x=>({...x,...(x.id==="SD-12-08"?{additional:"tests/database/student-assurance.sql"}:{})}))
]);
function walk(p){return readdirSync(p,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(p+"/"+x.name):[p+"/"+x.name])}
const code=walk("src").filter(p=>/\.tsx?$/.test(p));
save("implementation",{routes:code.filter(p=>p.startsWith("src/app/")&&/\/(page|route)\.tsx?$/.test(p)),
 actionModules:code.filter(p=>lines(p).some(line=>/^\s*["']use server["'];?/.test(line)))});
