import {HelpArticles} from "@/features/support/help-articles";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/supabase/server";
import { conversationSelection } from "@/features/messaging/conversation-link";
import { MessageWorkspace } from "@/features/messaging/message-workspace";

export default async function AdminChatPage({ searchParams }: { searchParams: Promise<{ thread?: string; ticket?: string }> }) {
  const account = await getAccount();
  if (!account) redirect("/login?next=%2Fadmin%2Fchat");
  const { thread, ticket } = conversationSelection(await searchParams);
  return (
    <main id="main-content" className="dashboard-width space-y-4 py-5">
      <h1 className="text-2xl font-bold">شات الإدارة</h1>
      {account.roles.includes("admin")&&<HelpArticles admin/>}
      <MessageWorkspace key={ticket ?? thread ?? "inbox"} threadId={thread} ticketId={ticket} roles={account.roles} />
    </main>
  );
}
