import { LiveAssignments } from "@/features/assignments/live-assignments";

export default function Page({ searchParams }: {
  searchParams: Promise<{ message?: string; assignment?: string | string[]; student?: string | string[] }>;
}) {
  return <LiveAssignments role="parent" searchParams={searchParams} />;
}
