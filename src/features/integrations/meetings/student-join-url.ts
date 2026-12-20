import { redirect } from "next/navigation";
import "server-only";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { manualMeetingUrl } from "./manual";

export async function studentJoinUrl(session: string) {
  const [account, client] = await Promise.all([getAccount(), sessionClient()]);
  if (!account?.roles.includes("student")) redirect("/account");
  const id = typeof session === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(session) ? session : null;
  const result = id ? await client?.rpc("class_session_join_url", { p_session: id }) : null;
  return !result?.error && typeof result?.data === "string" ? manualMeetingUrl(result.data) : null;
}
