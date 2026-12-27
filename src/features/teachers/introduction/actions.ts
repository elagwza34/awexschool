"use server";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { externalSource, type Settings, type Version } from "./sources";
import { inspectMedia, storageMedia } from "./media";
import { metadata, signedVideo } from "./verification";

async function actor(role: string) {
  const user = await getAccount(),
    db = await sessionClient(true);
  if (!db || !user?.roles.includes(role)) throw Error("unauthorized");
  return { db, id: user.user.id };
}
function refresh() {
  for (const path of ["/admin/people", "/admin", "/admin/settings", "/account", "/teachers"])
    revalidatePath(path, "layout");
}
export async function beginIntro(value: string, upload: boolean) {
  const { db } = await actor("teacher");
  const parsed = upload ? { source: "upload", media: value } : externalSource(value);
  if (!parsed) return null;
  const result = await db.rpc("intro_draft", { p_source: parsed.source, p_media: parsed.media });
  return result.error ? null : (result.data as string);
}
export async function submitIntro(id: string, discard = false, previewOnly = false) {
  const { db, id: teacher } = await actor("teacher");
  const row = await db.rpc("intro_rows", { p_admin: false }).eq("id", id).single();
  const v = row.data as Version;
  if (!v || v.teacher !== teacher) return false;
  // A retry after a lost upload response must not trigger a second review notification.
  if (v.state !== "draft")
    return !discard && v.source === "upload" && ["submitted", "under_review", "published"].includes(v.state);
  if (!discard && !v.verified) {
    const config = (await db.rpc("intro_config")).data as Settings;
    if (!config?.enabled) return false;
    try {
      const facts =
        v.source === "upload"
          ? await inspectMedia(storageMedia(await signedVideo(v)), v.media, config.max_mb, config.max_seconds)
          : await metadata(v.source, v.media);
      const verified = await ownerClient()?.rpc("intro_attest", {
        p_actor: teacher,
        p_id: id,
        p_seconds: facts.duration,
        p_bytes: "bytes" in facts ? facts.bytes : null,
        p_revision: "revision" in facts ? facts.revision : null,
      });
      if (!verified || verified.error) return false;
    } catch {
      return false;
    }
  }
  if (previewOnly && v.source !== "upload") {
    refresh();
    return true;
  }
  const result = await db.rpc("intro_transition", { p_id: id, p_next: discard ? "discarded" : "submitted" });
  refresh();
  return !result.error;
}
export async function decideIntro(form: FormData) {
  const { db } = await actor("admin");
  const id = String(form.get("id")),
    next = String(form.get("next"));
  if (!["under_review", "published", "changes_requested", "rejected", "unpublished"].includes(next)) return false;
  if (next === "published") {
    const result = await db.rpc("intro_rows", { p_admin: true }).eq("id", id).single();
    const video = result.data as Version;
    if (!video?.verified) return false;
    try {
      if (video.source !== "upload" && (await metadata(video.source, video.media)).revision !== video.revision)
        return false;
    } catch {
      return false;
    }
  }
  const result = await db.rpc("intro_transition", {
    p_id: id,
    p_next: next,
    p_reason: String(form.get("reason") ?? "").trim() || null,
    p_seconds: Number(form.get("seconds")) || null,
  });
  refresh();
  return !result.error;
}
export async function configureIntro(form: FormData) {
  const { db } = await actor("admin");
  const result = await db.rpc("intro_configure", {
    p_config: {
      enabled: form.has("enabled"),
      uploads: form.has("uploads"),
      external: form.has("external"),
      max_mb: Number(form.get("max_mb")),
      max_seconds: Number(form.get("max_seconds")),
      retention_days: Number(form.get("retention_days")) || null,
      formats: form.getAll("formats"),
      providers: form.getAll("providers"),
    },
  });
  refresh();
  return !result.error;
}
