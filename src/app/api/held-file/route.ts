import { createHash } from "node:crypto";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { portalExtension } from "@/features/catalog/material-format";

export async function POST(request: Request) {
  const unavailable = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const size = Number(request.headers.get("content-length"));
  if (request.headers.get("origin") !== new URL(request.url).origin ||
      !Number.isSafeInteger(size) || size < 1 || size > 8192 ||
      !request.headers.get("content-type")?.startsWith("application/json")) return unavailable();
  const account = await getAccount();
  if (!account?.roles.includes("admin")) return unavailable();
  const input = await request.json().catch(() => null);
  if (typeof input?.reason !== "string" || typeof input?.id !== "string") return unavailable();
  const db = await sessionClient(true);
  const scope = await db?.rpc("open_held_file", { p_id: input.id, p_reason: input.reason });
  const key = scope?.data;
  if (scope?.error || typeof key !== "string" ||
      !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(png|jpg|pdf|ogg|webm)$/.test(key)) return unavailable();
  const service = ownerClient();
  if (!service) return unavailable();
  const { data, error } = await service.storage.from("portal-private").download(key);
  const limit = Math.min(5242880, Number(process.env.PORTAL_FILE_LIMIT_BYTES ?? 5242880));
  if (error || !data || !Number.isSafeInteger(limit) || data.size > limit) return unavailable();
  const bytes = new Uint8Array(await data.arrayBuffer());
  const ext = portalExtension(data.type.split(";")[0], bytes.subarray(0,4096), true);
  if (!ext || !key.endsWith("." + ext)) return unavailable();
  const verified = await service.rpc("attest_held_file", {
    p_id: input.id, p_actor: account.user.id, p_key: key,
    p_digest: createHash("sha256").update(bytes).digest("hex"),
  });
  if (verified.error || verified.data !== true) return unavailable();
  return new Response(bytes, { headers: {
    "Cache-Control": "private, no-store", "Content-Type": "application/octet-stream",
    "Content-Disposition": "attachment; filename=review." + ext, "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox", "Cross-Origin-Resource-Policy": "same-origin",
  } });
}
