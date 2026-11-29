import { redirect } from "next/navigation";
import { conversationHref } from "./conversation-link";

export default async function LegacyChatRedirect({ searchParams }: {
  searchParams: Promise<{ thread?: string | string[]; ticket?: string | string[] }>;
}) {
  redirect(conversationHref(await searchParams));
}
