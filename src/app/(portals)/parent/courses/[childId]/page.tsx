import { redirect } from "next/navigation";

// Keep bookmarks on the same session-scoped learner selector as the parent dashboard.
export default async function ParentChildCoursesPage({
  params,
}: {
  params: Promise<{ childId: string }>;
}) {
  const { childId } = await params;
  redirect(`/parent/courses?student=${encodeURIComponent(childId.toLowerCase())}`);
}
