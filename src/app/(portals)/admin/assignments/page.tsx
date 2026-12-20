import {ReviewQueue} from "@/features/exams/review-queue";
import { LiveAssignments } from "@/features/assignments/live-assignments";

export const metadata = { title: "الواجبات والتكليفات" };

export default function Page({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  return <><ReviewQueue role="admin"/><LiveAssignments role="admin" searchParams={searchParams} /></>;
}
