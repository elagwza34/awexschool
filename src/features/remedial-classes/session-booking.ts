import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAccount, sessionClient } from "@/lib/supabase/server";

export async function reserve(classId: string, offer: string, request: string, form: FormData) {
  "use server";
  if (!(await getAccount())?.roles.includes("student")) redirect("/account");
  const client = await sessionClient(true);
  const sessions = form.getAll("session").map(String);
  const result = sessions.length && sessions.every(id => /^[0-9a-f-]{36}$/i.test(id))
    ? await client?.rpc("book_remedial_sessions", {
        p_class: classId, p_offer: offer, p_request: request, p_sessions: sessions,
      })
    : null;
  revalidatePath("/student/remedial-classes");
  if (result?.error || result?.data !== request) {
    redirect("/student/remedial-classes?state=failed&class="+encodeURIComponent(classId));
  }
  revalidatePath("/account");
  redirect("/account?portal=student#payments");
}

export async function bookingOptions(classId: string) {
  if (!(await getAccount())?.roles.includes("student")) return null;
  return (await sessionClient())?.rpc("remedial_booking_options", { p_class: classId });
}
