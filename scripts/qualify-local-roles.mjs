import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { assertLiveTestEnvironment } from "./live-test.mjs";
import { verifyQaStack } from "./verify-qa-stack.mjs";

async function qualify() {
  const config = assertLiveTestEnvironment();
  if (process.env.LIVESCHOOL_EMPTY_QA !== "1" || config.url !== "http://127.0.0.1:54321") {
    throw Error("A disposable, empty, explicitly approved loopback project is required.");
  }
  await verifyQaStack(config);
  for (const file of ["provision-local-roles.mjs", "live-test.mjs"]) {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL(file, import.meta.url))], {
      cwd: fileURLToPath(new URL("../", import.meta.url)), stdio: "inherit", shell: false,
    });
    if (result.status !== 0) throw Error("Stopped at " + file + ". Check the disposable instance before retrying.");
  }
}
qualify().catch(error => {
  console.error("Local qualification blocked.", error.message);
  process.exitCode = 1;
});
