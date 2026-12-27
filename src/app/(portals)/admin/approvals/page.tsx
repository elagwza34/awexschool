import { legacyRequestTarget } from "@/dashboards/admin/legacy-request-target";
import { redirect } from "next/navigation";

// Preserve bookmarks and scoped video filters without maintaining a second dashboard.
export default async function Page({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  redirect(legacyRequestTarget(await searchParams));
}
