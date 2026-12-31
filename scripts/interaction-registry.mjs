import ts from "typescript";
import {readFileSync,writeFileSync,readdirSync} from "node:fs";
import {posix as path} from "node:path";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";

export const inventory="docs/functional-interaction-audit/interaction-matrix.json";
const read=file=>readFileSync(file,"utf8").replace(/^\uFEFF/,"");
const sourcePaths=new Set(readdirSync("src",{recursive:true,encoding:"utf8"}).map(k=>"src/"+k.replaceAll("\\","/")).filter(k=>/\.tsx?$/.test(k)));
const routes=[...sourcePaths].filter(k=>/\/(page\.tsx|route\.ts)$/.test(k)&&k.startsWith("src/app/"));
const toRoute=k=>"/"+k.slice(8).replace(/\([^)]+\)\//g,"").replace(/\/?(page\.tsx|route\.ts)$/,"");
const literalRoutes=routes.map(k=>new RegExp("^"+toRoute(k).replace(/\[\[?\.\.\..+?\]\]?/g,".*").replace(/\[.+?\]/g,"[^/]+")+"/?$"));
const native=/^(a|button|form|FilterForm|input|textarea|select|summary|video|audio|Button|Link|TabsTrigger|Input|Textarea|Select|SelectTrigger|Checkbox|Switch|RadioGroupItem|DropdownMenuItem|DialogTrigger|DialogClose|IconButton)$/;
const behavior=/^(onClick|onSubmit|onSelect|onValueChange|onCheckedChange|onChange|href)$/;

function resolve(file,ref){
  if(!ref.startsWith("@/")&&!ref.startsWith("."))return;
  const target=ref.startsWith("@/")?"src/"+ref.slice(2):path.join(path.dirname(file),ref);
  return ["",".ts",".tsx","/index.ts","/index.tsx"].map(ext=>target+ext).find(k=>sourcePaths.has(k));
}
export function inspect(file,text){
  const tree=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,file.endsWith(".tsx")?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  const imports=[],controls=[],issues=[];
  function walk(n){
    const spec=n.moduleSpecifier??(ts.isCallExpression(n)&&n.expression.kind===ts.SyntaxKind.ImportKeyword?n.arguments[0]:undefined);
    if(spec&&ts.isStringLiteral(spec)){
      const dependency=resolve(file,spec.text);
      if(dependency)imports.push(dependency);
    }
    if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
      const tag=n.tagName.getText(tree);
      const props=Object.fromEntries(n.attributes.properties.filter(ts.isJsxAttribute).map(a=>[a.name.getText(tree),a.initializer?.getText(tree)??"true"]));
      const hidden=props.type==='"hidden"'||props.type==="'hidden'";
      if(!hidden&&(native.test(tag)||Object.keys(props).some(k=>behavior.test(k))||props.role==='"button"')){
        const p=tree.getLineAndCharacterOfPosition(n.getStart(tree));
        const id=file+":"+(p.line+1)+":"+(p.character+1);
        const ancestors=[];
        for(let parent=n.parent?.parent;parent;parent=parent.parent)if(ts.isJsxElement(parent))ancestors.push(parent.openingElement.tagName.getText(tree));
        const spread=n.attributes.properties.some(ts.isJsxSpreadAttribute);
        const disabled=props.disabled||props["aria-disabled"];
        const label=props["aria-label"]??props.name??props.id??props.title??"";
        const signature=[tag,label,props.type,props.href,props.action,props.onClick,props.onSubmit,props.onChange].map(s=>s?.replace(/\s+/g," ")??"").join("|");
        controls.push({id,tag,signature,props,ancestors});
        const warn=reason=>issues.push({id,reason});
        if(!disabled||disabled==="{false}"){
          const href=props.href?.match(/^["'](.*)["']$/)?.[1];
          if(href!==undefined&&(!href.trim()||href==="#"||/^javascript:\s*void/.test(href)))warn("empty target");
          const target=href?.split(/[?#]/)[0];
          if(target?.startsWith("/")&&!target.startsWith("//")&&!target.includes(".")&&target!=="/admin/site-locks"&&!literalRoutes.some(r=>r.test(target)))warn("unknown static route");
          for(const [key,value] of Object.entries(props))if(/^on(Click|Submit|Change|Select)$/.test(key)&&/=>\s*(?:\{\s*\}|undefined|null)\s*\}$/.test(value))warn("empty "+key);
          if(/^\{\s*\(\)\s*=>\s*(?:toast\.success|setSuccess)\([^()]*\)\s*\}$/.test(props.onSubmit??""))warn("success without submission");
          if(props["aria-busy"]==='{true}'&&!spread)warn("constant busy state");
          if(!spread&&/^(Button|button)$/.test(tag)&&!Object.keys(props).some(k=>/^(on|form|asChild|popoverTarget|commandFor|ref)/.test(k))&&
             !ancestors.some(a=>/form$|Trigger|Close|Link|label/i.test(a))&&props.type!=='"reset"')warn("no visible button binding");
          if(tag==="form"&&!spread&&!props.action&&!props.onSubmit&&!props.onSubmitCapture&&!n.parent.getText(tree).includes("formAction")&&!n.parent.getText(tree).includes("name="))warn("missing submission target");
        }
      }
    }
    ts.forEachChild(n,walk);
  }
  walk(tree);
  return {imports,controls,issues};
}

export function reconcile(matrix){
  const seen=new Map(),issues=[];
  function visit(file){
    if(!file||seen.has(file)||!sourcePaths.has(file))return;
    const data=inspect(file,read(file));
    seen.set(file,data);
    issues.push(...data.issues);
    data.imports.forEach(visit);
  }
  for(const file of routes.filter(f=>/^src\/app\/(\(portals\)|account)\/.*page\.tsx$/.test(f))){
    visit(file);
    for(let p=path.dirname(file);p.startsWith("src/app");p=path.dirname(p))visit(p+"/layout.tsx");
  }
  const controls=new Map([...seen.values()].flatMap(v=>v.controls.map(c=>[c.id,c])));
  const known=new Map(matrix.rows.map(r=>[r.id,r]));
  const additions=[...controls.keys()].filter(k=>!known.has(k));
  const missing=[],changed=[];
  for(const r of matrix.rows){
    const c=controls.get(r.id);
    if(!c){if(r.status!=="NOT_APPLICABLE")missing.push(r.id);continue}
    if(r.tag!==c.tag||r.contract?.signature!==undefined&&r.contract.signature!==c.signature)changed.push(r.id);
  }
  return {controls,issues,additions,missing,changed};
}

export function category(r){
  const f=r.id;
  if(/finance|payment|refund|installment|checkout|agreement|balance|receipt|cart|settlement/.test(f))return "F";
  if(/document|attachment|video|photo|upload|media|evidence|export|introduction|player/.test(f)||r.kind==='"file"')return "G";
  if(/auth\/|account\/|permission|security|verified-contact/.test(f))return "H";
  if(/admin\/|review|approval|correction|decision|onboarding/.test(f))return "D";
  if(/assignment|lesson|course|attendance|exam|assessment|enrollment|session|remedial|grade|academic|group/.test(f))return "E";
  if(r.tag==="form"||r.formAction||/submit|save|update|send/i.test(r.handler))return "C";
  if(r.kind==="navigate"||/toggle|Dialog|Tabs|summary/.test(r.tag))return "A";
  return "B";
}
export function summary(rows){
  assert.equal(new Set(rows.map(r=>r.key)).size,rows.length);
  const statuses=["PASS_LIVE","PASS_ISOLATED","PARTIAL","NOT_TESTED","BLOCKED_EXTERNAL","NOT_APPLICABLE","FAIL"];
  const count=xs=>Object.fromEntries(statuses.map(s=>[s,xs.filter(r=>r.status===s).length]));
  assert(rows.every(r=>statuses.includes(r.status)));
  return {total:rows.length,applicable:rows.filter(r=>r.status!=="NOT_APPLICABLE").length,overall:count(rows),
    groups:Object.fromEntries([..."ABCDEFGH"].map(k=>[k,count(rows.filter(r=>r.group===k))])),
    roles:Object.fromEntries(["admin","manager","teacher","student","parent","customer_service","support"].map(k=>[k,count(rows.filter(r=>r.observedRoles.includes(k)))]))};
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const matrix=JSON.parse(read(inventory));
  const {controls,issues,additions,missing,changed}=reconcile(matrix);
  const drift={issues,additions,missing,changed};
  console.log(JSON.stringify(drift).slice(0,1600));
  if(process.argv.includes("--initialize")){
    for(const [i,r] of matrix.rows.entries()){
      if(r.key)continue;
      const key="LSI-"+String(i+1).padStart(4,"0");
      const control=controls.get(r.id);
      const group=category(r);
      Object.assign(r,{key,group,phase1:r.status,contract:{signature:control?.signature,locator:'[data-interaction="'+key+'"]',
        fixture:group==="F"?"synthetic ledger and payer":group==="G"?"private synthetic media":group==="H"?"restricted identity":group==="D"?"scoped review queue":"loopback role fixture",
        state:r.disabled||r.permission,expectedAction:r.expected,expectedRoute:r.kind==="navigate"?r.handler:null,
        persistence:r.databaseEffect,reference:r.regression||null}});
    }
    writeFileSync(inventory,JSON.stringify(matrix,null,1)+"\n");
  }
  if(matrix.rows.every(r=>r.key))console.log(JSON.stringify(summary(matrix.rows).overall));
  if(Object.values(drift).some(a=>a.length))process.exitCode=1;
}
