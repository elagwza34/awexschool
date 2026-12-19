import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

export function verifyLocalIdentity(config, status) {
  const origin = "http://127.0.0.1:54321";
  if (config?.url !== origin || status?.API_URL !== origin ||
      !config.key || !config.secretKey || config.key === config.secretKey ||
      ![status.PUBLISHABLE_KEY, status.ANON_KEY].includes(config.key) ||
      ![status.SECRET_KEY, status.SERVICE_ROLE_KEY].includes(config.secretKey)) {
    throw Error("Local QA endpoint and independently allowlisted keys must match the disposable stack.");
  }
}

export async function verifyQaStack(config) {
  if (process.env.DOCKER_HOST || process.env.DOCKER_CONTEXT || process.env.CONTAINER_HOST) {
    throw Error("External container targets are forbidden for local acceptance.");
  }
  // Fixed command only. Capture CLI status in memory and never forward its credentials.
  const result = spawnSync("supabase", ["status", "--workdir", "scripts/qa-local", "-o", "json"], {
    cwd: root, encoding: "utf8", windowsHide: true, shell: process.platform === "win32", timeout: 20000,
  });
  let status;
  try {
    if (result.status !== 0) throw Error();
    status = JSON.parse(result.stdout);
  } catch {
    throw Error("Cannot verify the disposable Supabase CLI stack.");
  }
  verifyLocalIdentity(config, status);
  const check = async (name, url, headers = {}) => {
    const response = await fetch(url, {headers, redirect: "error", signal: AbortSignal.timeout(5000)}).catch(() => null);
    if (!response?.ok) throw Error("Local QA service unavailable: " + name);
    return response;
  };
  const headers = { apikey: config.key };
  const settings = await check("Auth", config.url + "/auth/v1/settings", headers);
  const auth = await settings.json().catch(() => null);
  if (auth?.mailer_autoconfirm !== false || auth.disable_signup) throw Error("QA requires signup and email confirmation.");
  await check("Mailpit", "http://127.0.0.1:54324/api/v1/info");
  await check("Data API", config.url + "/rest/v1/grades?select=id&limit=1", headers);
  await check("Storage", config.url + "/storage/v1/status", headers);
}
