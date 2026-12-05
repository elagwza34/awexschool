"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { parseOperationTime } from "@/features/sessions/session-time";
import { financialOperations } from "./operations";

export type FinanceFeedback = { ok: true; id?: string } | { ok: false; unchanged?: boolean } | null;

export async function runFinance(_previous: FinanceFeedback, form: FormData): Promise<FinanceFeedback> {
  const [account, client] = await Promise.all([getAccount(), sessionClient(true)]);
  if (!account || !client) redirect("/login?next=%2Ffinance");
  const operation = financialOperations.find(({ name }) => name === form.get("operation"));
  if (!operation || !operation.roles.some((role) => account.roles.includes(role))) return { ok: false };
  const args: Record<string,string | boolean | null> = {};
  for (const field of operation.fields) {
    const input = form.get(field.key);
    const value = typeof input === "string" ? input.trim() : "";
    if (field.kind === "date") {
      const timestamp = value ? parseOperationTime(value) : null;
      if (!timestamp && (value || !field.optional)) return { ok: false };
      args[field.key] = timestamp;
    } else {
      args[field.key] = field.kind === "boolean" ? value === "yes" : value || null;
    }
  }
  const result = await client.rpc(operation.name,args);
  if (result.error) return { ok: false };
  if (result.data === false) return { ok: false, unchanged: true };
  const id = typeof result.data === "string" && /^(?:[a-f0-9-]{36}|[A-F0-9]{32})$/.test(result.data) ? result.data : undefined;
  revalidatePath("/finance");
  if (account.roles.includes("student")) revalidatePath("/account");
  return { ok: true, id };
}
