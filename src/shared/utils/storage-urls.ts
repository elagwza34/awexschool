export function storagePublicUrl(path: string | null | undefined): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url || !path || !/^\/course-covers\/[a-z0-9-]+\.(webp|png|jpe?g)$/.test(path)) return null;
  // The stored path includes the object key prefix. Storage also requires the bucket name.
  return `${url.replace(/\/$/, "")}/storage/v1/object/public/course-covers${path}`;
}
