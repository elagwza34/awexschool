"use server";

import { revalidatePath } from "next/cache";
import { getAccount, sessionClient } from "@/lib/supabase/server";

export async function documentInstruction(_: string, form: FormData) {
  const account = await getAccount();
  if (!account?.roles.includes("admin")) return "غير مصرح";
  const client = await sessionClient(true);
  const id = String(form.get("session") ?? "");
  if (!client || !/^[\da-f-]{36}$/i.test(id)) return "تعذر تحديد الحصة";
  const { data } = await client.from("class_sessions").select("starts_at,ends_at")
    .eq("id", id).eq("status", "completed").maybeSingle();
  if (!data) return "تعذر الوصول للحصة المكتملة";
  const origin = Date.parse(data.starts_at);
  const limit = Date.parse(data.ends_at);
  const stamp = (value: FormDataEntryValue | null) =>
    typeof value === "string" && /^\d{1,6}$/.test(value) ? origin + Number(value) * 60_000 : NaN;
  const start = stamp(form.get("start"));
  const end = form.get("end") === "" ? limit : stamp(form.get("end"));
  if (!(start < end && end <= limit)) return "راجع وقت التدريس";
  const outages = [];
  const until = form.getAll("until");
  for (const [index, value] of form.getAll("from").entries()) {
    const begins = stamp(value);
    const ends = stamp(until[index]);
    if (!(start <= begins && begins < ends && ends <= end)) return "راجع فترة العطل";
    outages.push({ begins: new Date(begins).toISOString(), ends: new Date(ends).toISOString() });
  }
  const result = await client.rpc("document_instruction", {
    p_session: id, p_start: new Date(start).toISOString(), p_end: new Date(end).toISOString(),
    p_outages: outages, p_reason: form.get("reason"),
  });
  if (result.error || !result.data) return "تعذر التوثيق. راجع الفترات وصلاحية المراجعة قبل اعتماد الحضور.";
  revalidatePath("/teacher/attendance");
  return "تم توثيق زمن التدريس";
}
