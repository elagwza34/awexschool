import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Initial approval stays intact. A submitted identity opens a second review.
export async function pendingApplications(client: SupabaseClient) {
  const ids: string[] = [];
  const batch = 100;
  for (let start = 0; ; start += batch) {
    const apps = await client.from("teacher_applications").select("id,status")
      .in("status", ["pending", "accepted"]).is("teacher_user_id", null)
      .order("created_at", { ascending: false }).order("id").range(start, start + batch - 1);
    if (!apps.data || apps.error) return { error: true, count: null, ids: [] };
    const accepted = apps.data.filter(row => row.status === "accepted").map(row => row.id);
    const records = accepted.length ? await client.from("teacher_intake_records").select("reference,kind")
      .in("reference", accepted).in("kind", ["identity", "verified"]) : { data: [], error: null };
    if (records.error || !records.data) return { error: true, count: null, ids: [] };
    const submitted = new Set(records.data.filter(row => row.kind === "identity").map(row => row.reference));
    const verified = new Set(records.data.filter(row => row.kind === "verified").map(row => row.reference));
    for (const row of apps.data) {
      if (row.status === "pending" || (submitted.has(row.id) && !verified.has(row.id))) ids.push(row.id);
    }
    if (apps.data.length < batch) return { error: false, count: ids.length, ids };
  }
}
