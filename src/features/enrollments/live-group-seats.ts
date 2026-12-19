import type { SupabaseClient } from "@supabase/supabase-js";

type SeatStatus = { group_id: string; seats_left: number; fee_minor: number; viewer_status: "member" | "reserved" | null };

export function reviewableGroupRequests(client: SupabaseClient) {
  return client.from("group_join_requests").select("*", { head: true, count: "exact" })
    .or(`status.eq.paid,and(status.eq.reserved,expires_at.gt.${new Date().toISOString()})`);
}

export function isGroupReservationExpired(expiresAt: string, now = Date.now()) {
  return Date.parse(expiresAt) <= now;
}

export async function loadGroupSeats(client: SupabaseClient | null, groupIds: string[]) {
  if (!client || !groupIds.length) return new Map<string, SeatStatus>();
  const { data, error } = await client.rpc("learning_group_seat_status", { p_groups: groupIds });
  const rows = !error && Array.isArray(data) ? data as SeatStatus[] : [];
  return new Map<string, SeatStatus>(rows.map((row) => [row.group_id, row]));
}
