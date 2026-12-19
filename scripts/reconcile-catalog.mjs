import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

const matrix = JSON.parse(readFileSync(new URL("../docs/audits/master-production-readiness/phase-objects.json", import.meta.url)));
const key = (kind, name) => JSON.stringify([kind, name]);
const parse = (kind, definition) => ["function", "policy", "storage policy"].includes(kind)
  ? JSON.parse(definition) : definition;

export function compareCatalog(rows, expectedCount) {
  if (!Array.isArray(rows) || rows.length !== expectedCount || expectedCount < 1) throw Error("Incomplete export");
  const source = new Map();
  const kinds = new Set(matrix.map(row => row.kind));
  for (const { kind, object_name: name, definition } of rows) {
    const id = key(kind, name);
    if (!kinds.has(kind) || typeof name !== "string" || !name || typeof definition !== "string" ||
        !definition || source.has(id)) throw Error("Invalid or duplicate catalog record");
    const value = parse(kind, definition);
    if (kind === "function" && (value.length !== 6 || !/^[a-f0-9]{32}$/.test(value[5]))) throw Error("Missing routine digest");
    source.set(id, value);
  }
  const differences = [];
  for (const { kind, name, definition } of matrix) {
    if (definition === null) continue;
    const id = key(kind, name);
    const remote = source.get(id);
    source.delete(id);
    const local = parse(kind, definition);
    if (remote === undefined) differences.push({ kind, name, change: "local only" });
    else if (JSON.stringify(local) !== JSON.stringify(remote)) {
      const fields = kind === "function" ? ["security", "volatility", "path", "owner", "execute", "body digest"]
        : kind === "policy" ? ["command", "roles", "using", "check"] : null;
      differences.push({ kind, name, change: "changed", fields: fields?.filter((_, i) =>
        JSON.stringify(local[i]) !== JSON.stringify(remote[i])) ?? ["definition"] });
    }
  }
  for (const id of source.keys()) {
    const [kind, name] = JSON.parse(id);
    differences.push({ kind, name, change: "export only" });
  }
  return differences;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const bytes = readFileSync(process.argv[2]);
  const rows = JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/, ""));
  const differences = compareCatalog(rows, Number(process.argv[3]));
  console.log(JSON.stringify({ sha256: createHash("sha256").update(bytes).digest("hex"),
    records: rows.length, differences }, null, 2));
  if (differences.length) process.exitCode = 2;
}
