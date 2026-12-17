import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

// Use the guardian's session client. The guardian_links policy verifies both active roles.
export async function activeLinkedStudentIds(client: SupabaseClient, guardianId: string, requestedLearner?: string | string[]) {
  const { data, error } = await client.from("guardian_links")
    .select("student_id")
    .eq("guardian_id", guardianId);
  if (error) return { ids: [] as string[], error: true };
  const linked = [...new Set((data ?? []).map(({ student_id }) => student_id as string))];
  // An explicit selection must never fall back to a sibling or the whole family.
  const ids = requestedLearner === undefined ? linked : linked.filter(id => id === requestedLearner);
  return { ids, error: false };
}
