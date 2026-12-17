import { examId } from "@/features/exams/access";
import { notFound, redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { ExamAttempt, type Attempt } from "@/features/exams/attempt";

export default async function ExamAttemptPage({ params }: { params: Promise<{ attempt: string }> }) {
  const [account, client, { attempt }] = await Promise.all([getAccount(), sessionClient(), params]);
  if (!account || !client) redirect("/login?next=%2Fexams");
  if (!account.roles.includes("student") || !examId.test(attempt)) notFound();
  const result = await client.rpc("exam_attempt_view", { p_attempt: attempt });
  if (result.error || !result.data || result.data.id !== attempt.toLowerCase()) notFound();
  return <main id="main-content" className="dashboard-width py-5"><ExamAttempt initial={result.data as Attempt} /></main>;
}
