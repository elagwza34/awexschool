import "server-only";
import { createHash } from "node:crypto";
import { ownerClient } from "@/lib/supabase/server";
import { embed, type Version } from "./sources";
export async function metadata(source: Version["source"], media: string) {
  if (!embed(source, media)) throw Error("unsupported");
  const endpoint =
    source === "youtube"
      ? "https://www.youtube.com/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D" + media
      : "https://vimeo.com/api/oembed.json?url=https%3A%2F%2Fvimeo.com%2F" + media;
  const response = await fetch(endpoint, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw Error("unavailable");
  const info = await response.json();
  if (info.type !== "video" || typeof info.title !== "string" || !info.author_name) throw Error("invalid");
  const duration = typeof info.duration === "number" && info.duration > 0 ? Math.ceil(info.duration) : null;
  const revision = createHash("sha256")
    .update(JSON.stringify([source, media, info.title, info.author_name, info.upload_date, duration]))
    .digest("hex");
  return { duration, revision };
}
export async function signedVideo(v: Pick<Version, "teacher" | "id" | "media">) {
  const key = v.teacher + "/" + v.id + "." + v.media;
  const signed = await ownerClient()?.storage.from("teacher-intros").createSignedUrl(key, 90);
  if (!signed?.data) throw Error("unavailable");
  return signed.data.signedUrl;
}
