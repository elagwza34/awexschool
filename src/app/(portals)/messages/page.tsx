import { redirect } from "next/navigation";
import { getAccount } from "@/features/auth/supabase-server";
import { MessageWorkspace } from "@/features/messaging/message-workspace";

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ thread?: string; ticket?: string }> }) {
  const [account, { thread, ticket }] = await Promise.all([getAccount(), searchParams]);
  if (!account) redirect("/login?next=%2Fmessages");
  return <main id="main-content" className="dashboard-width space-y-4 py-5">
    <h1 className="text-2xl font-bold">المحادثات</h1>
    <MessageWorkspace key={ticket ?? thread ?? "inbox"} threadId={ticket ? undefined : thread} ticketId={ticket} roles={account.roles} />
  </main>;
}
