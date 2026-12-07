export function stageImageUrl(path?: string | null): string {
  if (!path) return "";
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  return base ? `${base}/storage/v1/object/public/stage-images/${path}` : "";
}