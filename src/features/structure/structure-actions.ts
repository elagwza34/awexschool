"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAccount, ownerClient } from "@/lib/supabase/server";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const kinds = ["stages", "grades", "subjects"] as const;
type Kind = (typeof kinds)[number];

async function requireAdmin() {
  const account = await getAccount();
  if (!account?.roles.includes("admin")) redirect("/account?message=denied");
  const admin = ownerClient();
  if (!admin) redirect("/account?message=denied");
  return admin;
}

const destination = (kind: string, message: string) =>
  `/admin/structure?tab=${kind}&message=${message}`;

export async function saveStructureItem(form: FormData) {
  const admin = await requireAdmin();
  const kind = text(form, "kind");
  const id = text(form, "id");
  const name = text(form, "name");
  const stageId = text(form, "stage_id");
  const imagePath = text(form, "image_path");
  if (!kinds.includes(kind as Kind) || name.length < 2 || name.length > 80)
    redirect(destination(kind, "invalid"));
  if (kind === "grades" && !stageId) redirect(destination(kind, "invalid"));

  if (kind === "subjects") {
    const revision = Number(text(form,"revision"));
    const position = Number(text(form,"position"));
    const languages = form.getAll("languages").map(String);
    let links: unknown;
    try { links = JSON.parse(text(form,"links")); } catch { redirect(destination(kind,"invalid")); }
    if (!Array.isArray(links) || !languages.length || !Number.isInteger(position) || position < 0 ||
        !Number.isInteger(revision) || (id ? revision < 0 : revision !== -1)) redirect(destination(kind,"invalid"));
    const {error} = await admin.rpc("save_subject_catalog",{
      p_id:id || randomUUID(), p_revision:revision, p_links:links,
      p_item:{name, name_en:text(form,"name_en"), description:text(form,"description"),
        image_path:imagePath, category:text(form,"category"), languages, active:form.has("active"), position},
    });
    if (error) redirect(destination(kind,error.code==="23505"?"duplicate":"failed"));
    revalidatePath("/","layout");
    redirect(destination(kind,"saved"));
  }
  if (id) {
    const patch: Record<string, unknown> = { name };
    if (imagePath)
      patch.image_path = imagePath;
    const { error } = await admin.from(kind).update(patch).eq("id", id);
    if (error) {
      console.error("[Structure] update failed", kind, error.message);
      redirect(destination(kind, error.code === "23505" ? "duplicate" : "failed"));
    }
  } else {
    const newId = randomUUID();
    let query = admin.from(kind).select("position").order("position", { ascending: false }).limit(1);
    if (kind === "grades") query = query.eq("stage_id", stageId);
    const { data } = await query;
    const position = Number((data?.[0] as { position: number } | undefined)?.position ?? 0) + 1;
    const payload: Record<string, unknown> =
      kind === "stages"
        ? { id: newId, name, position, image_path: imagePath || null }
        : { id: newId, name, position, stage_id: stageId, image_path: imagePath || null };
    const { error } = await admin.from(kind).insert(payload);
    if (error) {
      console.error("[Structure] insert failed", kind, error.message);
      redirect(destination(kind, error.code === "23505" ? "duplicate" : "failed"));
    }
  }

  revalidatePath("/admin/structure");
  redirect(destination(kind, "saved"));
}

// Server-side upload (service_role) so image storage does not depend on
// browser storage RLS. Never throws/redirects: always returns a serializable
// result so the client can distinguish validation and availability errors.
export async function uploadStageImage(
  form: FormData,
): Promise<{ path?: string; error?: string }> {
  try {
    const account = await getAccount();
    if (!account?.roles.includes("admin")) return { error: "denied" };
    const admin = ownerClient();
    if (!admin) return { error: "unavailable" };
    const file = form.get("file");
    if (!file || typeof file === "string" || !("arrayBuffer" in file))
      return { error: "invalid" };
    const blob = file as File;
    if (blob.size === 0 || blob.size > 5_242_880) return { error: "invalid" };
    const bytes = Buffer.from(await blob.arrayBuffer());
    const format = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      ? { ext: "png", type: "image/png" }
      : bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
        ? { ext: "jpg", type: "image/jpeg" }
        : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
          ? { ext: "webp", type: "image/webp" }
          : null;
    if (!format || (blob.type && blob.type !== format.type)) return { error: "invalid" };
    const path = `stages/${randomUUID()}.${format.ext}`;
    const { error } = await admin.storage
      .from("stage-images")
      .upload(path, bytes, { contentType: format.type });
    if (error) return { error: "failed" };
    return { path };
  } catch {
    return { error: "failed" };
  }
}

export async function deleteStructureItem(form: FormData) {
  const admin = await requireAdmin();
  const kind = text(form, "kind");
  const id = text(form, "id");
  if (!kinds.includes(kind as Kind) || !id) redirect("/admin/structure?message=invalid");

  if (kind === "subjects") redirect(destination(kind,"invalid"));
  const { error } = await admin.from(kind).delete().eq("id", id);
  if (error) {
    console.error("[Structure] delete failed", kind, error.message);
    redirect(
      `/admin/structure?tab=${kind}&message=${error.code === "23503" ? "in-use" : "failed"}`,
    );
  }

  revalidatePath("/admin/structure");
  redirect(destination(kind, "deleted"));
}
