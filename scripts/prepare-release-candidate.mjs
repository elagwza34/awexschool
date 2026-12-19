// Private, local qualification. No upload, link, migration or inherited app credentials.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { checkMigrationInventory } from "./verify-cloud-staging.mjs";

const git = (...args) => execFileSync("git", args, {encoding:"utf8", maxBuffer:16000000}).trimEnd();
const sha = value => createHash("sha256").update(value).digest("hex");
const inventory = "docs/teacher-dashboard-v2/08_SQL_HANDOFF/qualification.sha256";
function snapshot() {
  const deleted = new Set(git("ls-files","--deleted","-z").split("\0"));
  const files = git("ls-files","--cached","--others","--exclude-standard","-z","--",
    "src","public","package.json","package-lock.json","tsconfig.json","next.config.ts",
    "postcss.config.mjs","components.json").split("\0").filter(path => path && !deleted.has(path)).sort();
  const entries = files.map(path => {
    if (/[\r\n\\:]/.test(path) || /(^|\/)\.|\.(pem|key|pfx|env|sql|zip|bak|log)$/i.test(path) ||
        !lstatSync(path).isFile()) throw Error("Unexpected release input");
    return sha(readFileSync(path))+"  "+path;
  });
  return { files, sourceSHA256:sha(entries.join("\n")), commit:git("rev-parse","HEAD"),
    dirty:Boolean(git("status","--porcelain")), sql:checkMigrationInventory(),
    databaseManifestSHA256:sha(readFileSync(inventory)) };
}
const initial = snapshot();
const started = new Date().toISOString();
const release = "v2.1-"+started.replace(/\D/g,"")+"-"+initial.sourceSHA256.slice(0,12);
const out = ".release-artifacts/"+release;
mkdirSync(out,{recursive:true});
if (!git("check-ignore",out+"/source.zip")) throw Error("Release output must be ignored");
execFileSync(process.execPath,["scripts/qualify-production-build.mjs"],{stdio:"inherit"});
const list = out+"/files.txt";
writeFileSync(list,initial.files.join("\n")+"\n");
const artifact = out+"/source.zip";
execFileSync("tar.exe",["-a","-cf",artifact,"-T",list]);
const paths = execFileSync("tar.exe",["-tf",artifact],{encoding:"utf8",maxBuffer:16000000})
  .trimEnd().split(/\r?\n/).sort();
if (JSON.stringify(paths)!==JSON.stringify(initial.files) ||
    JSON.stringify(snapshot())!==JSON.stringify(initial)) throw Error("Release inputs changed");
const metadata = { ...initial, files:paths.length, release, started, completed:new Date().toISOString(),
  artifactSHA256:sha(readFileSync(artifact)), database:"V2.1 through 20261219061000, MFA hook and R08 postflight required",
  directlyApplied:["20261217163000","20261219061000"],
  deploymentApproved:false };
writeFileSync(out+"/release.json",JSON.stringify(metadata,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify(metadata));
