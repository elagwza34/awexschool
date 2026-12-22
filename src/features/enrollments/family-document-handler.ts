import "server-only";
import { matchesPrivateUploadOrigin } from "@/features/auth/private-upload-origin";
import { portalExtension } from "@/features/catalog/material-format";
import { boundedBytes } from "@/lib/supabase/private-files";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const deny = (status = 403) => new Response(null, { status, headers: { "Cache-Control": "private, no-store" } });

export async function handleFamilyDocument(request: Request) {
  if (!matchesPrivateUploadOrigin(request)) return deny();
  const account = await getAccount();
  const session = await sessionClient(true);
  if (!account || !session) return deny(401);
  const params = new URL(request.url).searchParams;
  const document = params.get("document");
  if (document !== null) {
    if (!account.roles.includes("admin") || !uuid.test(document)) return deny();
    const { data: key, error } = await session.rpc("family_evidence_read", { p_document: document });
    if (error || typeof key !== "string" || !/^family\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|png|jpg)$/.test(key)) return deny();
    const result = await ownerClient()?.storage.from("portal-private").download(key);
    if (!result?.data || result.error) return deny(503);
    return new Response(result.data, { headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/octet-stream",
      "Content-Disposition": "attachment; filename=relationship." + key.split(".").pop(),
      "X-Content-Type-Options": "nosniff",
    }});
  }

  const id = params.get("request") ?? "";
  const previous = params.get("previous") ?? "";
  if (!account.roles.includes("parent") || !uuid.test(id) || !uuid.test(previous)) return deny();
  const size = Number(request.headers.get("content-length"));
  const limit = Math.min(5242880, Number(process.env.PORTAL_FILE_LIMIT_BYTES ?? 5242880));
  if (!Number.isSafeInteger(size) || !Number.isSafeInteger(limit) || size <= 0 || size > limit + 32768) return deny(413);
  const permission = await session.rpc("family_evidence_history");
  if (permission.error || !permission.data?.some((row: {request:string;id:string;stage:string;current_step:boolean}) =>
    row.request === id && row.id === previous && row.current_step && ["required","declined"].includes(row.stage))) return deny();
  const bytes = await boundedBytes(request, size);
  if (bytes instanceof Response) return bytes;
  const form = await new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": request.headers.get("content-type") ?? "",
  }}).formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size > limit) return deny(400);
  const ext = portalExtension(file.type, new Uint8Array(await file.slice(0,4096).arrayBuffer()), false);
  if (!ext) return deny(415);
  const service = ownerClient();
  if (!service) return deny(503);
  const key = "family/" + id + "/" + crypto.randomUUID() + "." + ext;
  const bucket = service.storage.from("portal-private");
  const saved = await bucket.upload(key,file,{ upsert:false,contentType:file.type });
  if (saved.error) return deny(503);
  const committed = await service.rpc("family_evidence_commit", {
    p_actor: account.user.id, p_request: id, p_previous: previous, p_key: key,
  });
  // An ambiguous network outcome must not destroy a committed proof.
  if (!committed.error && committed.data === false) await bucket.remove([key]);
  if (committed.error || committed.data !== true) return deny(409);
  return new Response(null, {status:204});
}
