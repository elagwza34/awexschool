// Preserve scoped video filters on bookmarks from both former request routes.
export function legacyRequestTarget(query: Record<string, string | string[] | undefined>) {
  const filters = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (key.startsWith("intro.") && typeof value === "string") filters.set(key, value);
  }
  return filters.size
    ? "/admin/people?tab=teacher&view=reviews&" + filters + "#videos"
    : "/admin#pending-title";
}
