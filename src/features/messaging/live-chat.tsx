import { redirect } from "next/navigation";
import { conversationHref } from "@/features/messaging/conversation-link";

export async function LiveChat({ role, section, searchParams }: {
  role: string;
  section: "chat" | "admin-chat";
  searchParams: Promise<{ contact?: string; user?: string; thread?: string; ticket?: string }>;
}) {
  const params = await searchParams;
  redirect(conversationHref(params));
}
