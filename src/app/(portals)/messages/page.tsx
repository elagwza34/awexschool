import { redirect } from "next/navigation";
import { getAccount } from "@/lib/supabase/server";
import { conversationSelection } from "@/features/messaging/conversation-link";
import { MessageWorkspace } from "@/features/messaging/message-workspace";

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ thread?: string; ticket?: string }> }) {
  const [account, query] = await Promise.all([getAccount(), searchParams]);
  if (!account) redirect("/login?next=%2Fmessages");
  const { thread, ticket } = conversationSelection(query);
  if (account.roles.length === 1 && account.roles[0] === "teacher") {
    redirect(ticket ? "/teacher/help?ticket="+ticket : "/teacher/inbox"+(thread ? "?thread="+thread : ""));
  }
  return <main id="main-content" className="dashboard-width space-y-4 py-5">
    <h1 className="text-2xl font-bold">المحادثات</h1>
    <MessageWorkspace key={ticket ?? thread ?? "inbox"} threadId={thread} ticketId={ticket} roles={account.roles} />
  </main>;
}
