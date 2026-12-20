import { LiveAssignments } from "@/features/assignments/live-assignments";

export const metadata = { title: "الاختبارات والواجبات" };

export default function Page({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  return <LiveAssignments role="student" searchParams={searchParams} />;
}
