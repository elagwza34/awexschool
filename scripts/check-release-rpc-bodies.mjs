// Emit a read-only comparison query. Never send SQL bodies or project credentials.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
const directory = "supabase/migrations";
const pattern = /create\s+(?:or\s+replace\s+)?function\s+public\.(exam_transition|exam_release|exam_release_answers|exam_save_draft|assign_created_account_role)\s*\([^;]*?\bas\s+(\$\w*\$)([\s\S]*?)\2/gi;
const rows = [];
for (const file of readdirSync(directory).sort()) {
  if (!/^\d{14}_.*\.sql$/.test(file)) continue;
  const sql = readFileSync(directory + "/" + file, "utf8");
  for (const [, name, , body] of sql.matchAll(pattern)) {
    const sha = createHash("sha256").update(body.replaceAll("\r", "")).digest("hex");
    rows.push("('" + file.slice(0,14) + "','" + name.toLowerCase() + "','" + sha + "')");
  }
}
if (!rows.length) throw Error("Missing migration definitions");
console.log(`with known(version,fn,digest) as (values
${rows.join(",\n")})
select p.oid::regprocedure::text as signature, p.prosecdef as definer,
 has_function_privilege('anon',p.oid,'execute') as anonymous,
 has_function_privilege('authenticated',p.oid,'execute') as signed_in,
 has_function_privilege('service_role',p.oid,'execute') as backend,
 array(select version from known k where k.fn=p.proname and
   k.digest=encode(sha256(convert_to(replace(p.prosrc,chr(13),''),'UTF8')),'hex')
   order by version) as exact_body_versions
from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in (select fn from known)
order by 1;`);
