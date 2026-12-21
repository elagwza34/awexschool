import "server-only";
import { cache } from "react";
import { getAccount, getVerifiedSession } from "@/lib/supabase/server";
import { isTeacherApplicant } from "@/features/teachers/teacher-session";
import { verifiedGoogleIdentity } from "./google-flow";
import { dashboardFor } from "./dashboard-roles";

export const publicAccountDestination = cache(async function () {
  const account = await getAccount();
  if (account?.roles.length) return dashboardFor(account.roles);
  // Applicants may be authenticated while profile RLS hides their roleless row.
  const session = await getVerifiedSession();
  if (!session) return undefined;
  if (await isTeacherApplicant(session.client)) return "/account/teacher";
  if (verifiedGoogleIdentity(session.user)) {
    const state = await session.client.rpc("google_account_state");
    if (!state.error && state.data === "incomplete") return "/account/google";
  }
  return "/account";
});
