import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const production = "ttldhvtrhsaiqxddcdwa";
const excluded = new Set([production, "bkgxjutnfkslpgshufhb", "rlppzlcdkwrxsuekszcm", "ckhjkfqdruzisnsvsjbo"]);
// Pin the cloud identity here only after the owner approves the dedicated project.
// Never infer approval from a project name, the CLI link, or a dotenv file.
const approved = null;

export function checkCloudIdentity(projects, pin, linkedRef) {
  if (!/^[a-z]{20}$/.test(pin?.ref ?? "") || excluded.has(pin.ref) ||
      !/^[a-z]{20}$/.test(pin.organization ?? "") || !pin.region ||
      linkedRef !== production || !Array.isArray(projects)) {
    throw Error("Cloud staging identity unavailable or excluded.");
  }
  const matches = projects.filter(p => p.ref === pin.ref || p.id === pin.ref ||
    (p.name === "liveschool-staging" && p.organization_id === pin.organization));
  const [p] = matches;
  if (matches.length !== 1 || p.id !== pin.ref || p.ref !== pin.ref ||
      p.name !== "liveschool-staging" || p.organization_id !== pin.organization ||
      p.region !== pin.region || p.status !== "ACTIVE_HEALTHY" || p.linked !== false) {
    throw Error("Cloud staging metadata mismatch.");
  }
  return new URL("https://" + pin.ref + ".supabase.co").origin;
}

export function checkMigrationInventory() {
  const manifest = readFileSync(resolve(root, "docs/teacher-dashboard-v2/08_SQL_HANDOFF/qualification.sha256"), "utf8");
  const pending = new Set(readdirSync(resolve(root, "supabase/migrations"))
    .filter(name => name.endsWith(".sql")).map(name => "supabase/migrations/" + name));
  const migrations = pending.size;
  const lines = manifest.trim().split(/\r?\n/);
  for (const line of lines) {
    const [digest, file] = line.split("  ");
    if (!/^(supabase\/migrations|docs\/teacher-dashboard-v2\/08_SQL_HANDOFF)\/[\w.-]+\.sql$/.test(file) ||
        createHash("sha256").update(readFileSync(resolve(root, file))).digest("hex") !== digest ||
        (file.startsWith("supabase/") && !pending.delete(file))) {
      throw Error("SQL inventory mismatch.");
    }
  }
  if (!migrations || pending.size) throw Error("Incomplete migration inventory.");
  return { migrations, files: lines.length };
}

export function verifyCloudStaging() {
  if (!approved) throw Error("No approved cloud staging project pinned.");
  const windows = process.platform === "win32";
  const raw = execFileSync(windows ? "cmd.exe" : "supabase",
    windows ? ["/d", "/c", "supabase projects list -o json"] : ["projects", "list", "-o", "json"],
    { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 30000, windowsHide: true });
  return checkCloudIdentity(JSON.parse(raw), approved,
    readFileSync(resolve(root, "supabase/.temp/project-ref"), "utf8").trim());
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log("Verified SQL file hashes", checkMigrationInventory());
    verifyCloudStaging();
    console.log("Verified cloud project identity only.");
  } catch {
    console.error(approved ? "Cloud preflight failed." : "Cloud preflight blocked. No approved staging project pinned.");
    process.exitCode = 1;
  }
}
