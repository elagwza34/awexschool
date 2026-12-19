// Compile the release code paths without inheriting developer credentials.
// The resulting .next directory is for local qualification only.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const env = {};
for (const [key, value] of Object.entries(process.env)) {
  if (/^(path|systemroot|comspec|pathext|windir|home|userprofile|temp|tmp|tmpdir|localappdata|appdata|number_of_processors|processor_architecture|lang)$/i.test(key)) env[key] = value;
}
for (const file of [".env", ".env.local", ".env.production", ".env.production.local"]) {
  try {
    const keys = Object.keys(parseEnv(readFileSync(cwd + file, "utf8")));
    for (const key of keys) env[key] = "";
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
Object.assign(env, {
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  LIVESCHOOL_ENV: "production",
  NEXT_PUBLIC_LIVESCHOOL_ENV: "production",
  LIVESCHOOL_WEB_ORIGIN: "http://127.0.0.1:3150",
  NEXT_PUBLIC_SUPABASE_URL: "https://qualification.invalid",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "unconfigured",
});
const { scripts } = JSON.parse(readFileSync(cwd + "package.json", "utf8"));
if (scripts.build !== "next build --webpack") throw Error("Review changed release build command");
const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"], {
  cwd, env, stdio: "inherit", shell: false,
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
