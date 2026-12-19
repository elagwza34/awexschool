// Auth callbacks may use an internal proxy. File writes require the browser origin.
export function privateUploadSite(env: Record<string, string | undefined>) {
  if (env.NODE_ENV === "production" &&
      env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") === "https://ttldhvtrhsaiqxddcdwa.supabase.co") {
    return "https://liveschool.awexen.com";
  }
  return env.LIVESCHOOL_WEB_ORIGIN;
}

export function matchesPrivateUploadOrigin(request: Request, configured = privateUploadSite(process.env)) {
  const supplied = request.headers.get("origin");
  if (!supplied) return false;
  try {
    const site = new URL(configured || request.url);
    if (site.username || site.password || (site.protocol !== "https:" &&
        !(site.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname)))) return false;
    return supplied === site.origin;
  } catch {
    return false;
  }
}
