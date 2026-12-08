"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sessionClient } from "@/lib/supabase/server";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function requestGroupSeat(groupId: string, form: FormData) {
  const filters = new URLSearchParams();
  for (const key of ["stage", "grade", "subject", "track", "day"]) {
    const value = form.get(key);
    if (typeof value === "string" && /^[a-z0-9-]{1,120}$/i.test(value)) filters.set(key, value);
  }
  if (!uuid.test(groupId)) redirect("/groups?seat=unavailable");
  const client = await sessionClient(true);
  const result = await client?.rpc("request_learning_group_seat", { p_group: groupId });
  filters.set("seat", result?.data === "reserved" || result?.data === "member" ? result.data
    : result?.error?.message === "group_capacity" ? "full" : "unavailable");
  revalidatePath("/groups");
  redirect("/groups?" + filters);
}

export async function reviewGroupSeat(requestId: string, approve: boolean) {
  const client = await sessionClient(true);
  const result = uuid.test(requestId) && await client?.rpc("review_learning_group_request", {
    p_request: requestId, p_approve: approve === true,
  });
  const message = result && result.data === true ? approve ? "group-approved" : "group-rejected" : "group-review-failed";
  revalidatePath("/groups");
  revalidatePath("/admin/group-requests");
  redirect("/admin/groups?tab=requests&message=" + message);
}
