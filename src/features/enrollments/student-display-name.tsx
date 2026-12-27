import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/lib/supabase/server";

async function rename(id: string, previous: string, form: FormData) {
  "use server";
  if (!(await getAccount())?.roles.includes("admin")) redirect("/account");
  const db = await sessionClient(true);
  const result = await db?.rpc("admin_student_name", {
    p_student: id,
    p_previous: previous,
    p_name: String(form.get("name") ?? "").trim(),
  });
  const ok = result?.data === true && !result.error;
  if (ok) revalidatePath("/admin/people");
  redirect("/admin/people?tab=student&view=accounts&message=" + (ok ? "saved" : "rename-failed"));
}

export function StudentDisplayName({ id, name }: { id: string; name: string }) {
  return (
    <details className="rounded-xl border p-3">
      <summary className="cursor-pointer font-semibold">تعديل اسم العرض</summary>
      <form action={rename.bind(null, id, name)} className="mt-3 flex flex-wrap items-end gap-2">
        <label className="grid min-w-0 flex-1 gap-1">
          اسم الطالب
          <input name="name" required minLength={2} maxLength={80} defaultValue={name} className="field" />
        </label>
        <button className="ts-action" type="submit">
          حفظ الاسم
        </button>
      </form>
    </details>
  );
}
