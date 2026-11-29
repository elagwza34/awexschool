import { MyCourses } from "@/features/catalog/my-courses";

export default async function Page({ searchParams }: { searchParams: Promise<{ student?: string | string[] }> }) {
  return <MyCourses role="parent" requestedLearner={(await searchParams).student} />;
}
