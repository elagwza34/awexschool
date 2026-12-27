import { redirect } from "next/navigation";

// Preserve bookmarks and scoped video filters without maintaining a second dashboard.
export default async function Page({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams({ tab: "requests" });
  for (const [key, value] of Object.entries(await searchParams)) {
    if (key.startsWith("intro.") && typeof value === "string") params.set(key, value);
  }
  redirect("/admin/people?" + params);
}
