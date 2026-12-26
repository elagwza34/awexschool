import { sessionClient } from "@/lib/supabase/server";
import { metadata, signedVideo } from "@/features/teachers/introduction/verification";
import { embed, type Version } from "@/features/teachers/introduction/sources";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params,
    headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  const missing = () => new Response(null, { headers, status: 404 });
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return missing();
  const result = await (await sessionClient())?.rpc("intro_play", { p_id: id });
  const v = result?.data as Version;
  if (!v || v.id !== id) return missing();
  try {
    if (v.source === "upload") return Response.json({ url: await signedVideo(v), upload: true }, { headers });
    const url = embed(v.source, v.media);
    if (!url || (await metadata(v.source, v.media)).revision !== v.revision) return missing();
    return Response.json({ url, upload: false }, { headers });
  } catch {
    return missing();
  }
}
