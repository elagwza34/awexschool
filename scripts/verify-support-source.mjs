import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const path="docs/teacher-dashboard-v2/08_SQL_HANDOFF/";
const names=new Set(["configure_service","open_service_ticket","respond_resolution","resolution_available","configure_calendar","await_requester","service_queue_controls","configure_service_levels","review_service_assignment","run_service_deadlines"]);
const normalize=body=>body.replace(/^ +/gm,"");
function definitions(text){
  return [...text.replaceAll("\r","").matchAll(/create (?:or replace )?function public\.(\w+)\([^;]*?\bas\s+\$\$([\s\S]*?)\$\$;/gi)]
    .filter(m=>names.has(m[1])).map(m=>[m[1],m[2]]);
}
const source=new Map();
for(const file of readdirSync("supabase/migrations").filter(n=>n.endsWith(".sql")).sort()){
  for(const [name,body] of definitions(readFileSync("supabase/migrations/"+file,"utf8")))source.set(name,body);
}
const target=new Map(definitions(readFileSync(path+"82-support-trial.sql","utf8")));
assert.equal(target.size,10);
const values=[];
for(const [name,body] of target){
  assert.ok(source.has(name),name);
  assert.ok(normalize(source.get(name))===normalize(body),"review non-indentation differences in "+name);
  const digest=createHash("sha256").update(body).digest("hex");
  values.push("('"+name+"','"+digest+"')");
}
writeFileSync(path+"85-support-hashes.sql","with expected(name,digest) as (values "+values.join(",\n")+")\nselect count(*) signatures,count(*) filter(where encode(sha256(convert_to(replace(p.prosrc,chr(13),''),'UTF8')),'hex')=e.digest) exact_bodies from expected e left join pg_proc p on p.proname=e.name and p.pronamespace='public'::regnamespace;\n");
