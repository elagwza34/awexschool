// Behind a reverse proxy the internal request URL can point at the Node listener.
export function matchesPrivateUploadOrigin(request: Request, configured = process.env.LIVESCHOOL_WEB_ORIGIN) {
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
