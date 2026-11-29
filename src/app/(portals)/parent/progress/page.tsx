import { LiveProgress } from "@/features/dashboards/live-progress";

export const metadata = { title: "التقدّم والنشاط" };

export default async function Page({ searchParams }: { searchParams: Promise<{ student?: string | string[] }> }) {
  return <LiveProgress role="parent" requestedLearner={(await searchParams).student} />;
}
