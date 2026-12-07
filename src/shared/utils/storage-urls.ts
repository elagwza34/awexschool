export function storagePublicUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const url = typeof process !== "undefined" && process.env.NEXT_PUBLIC_SUPABASE_URL
    ? process.env.NEXT_PUBLIC_SUPABASE_URL
    : undefined;
  if (!url) return path;
  return `${url.replace(/\/$/, "")}/storage/v1/object/public${path}`;
}
