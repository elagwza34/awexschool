"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAccount, sessionClient } from "@/features/auth/supabase-server";
import { financialOperations } from "./operations";

export type FinanceFeedback = { ok: boolean; id?: string } | null;

export async function runFinance(_previous: FinanceFeedback, form: FormData): Promise<FinanceFeedback> {
  const [account, client] = await Promise.all([getAccount(), sessionClient(true)]);
  if (!account || !client) redirect("/login?next=%2Ffinance");
  const operation = financialOperations.find(({ name }) => name === form.get("operation"));
  if (!operation || !operation.roles.some((role) => account.roles.includes(role))) return { ok: false };
  const args: Record<string,string | boolean | null> = {};
  for (const field of operation.fields) {
    const input = form.get(field.key);
    const value = typeof input === "string" ? input.trim() : "";
    args[field.key] = field.kind === "boolean" ? value === "yes" : value || null;
  }
  const result = await client.rpc(operation.name,args);
  if (result.error) return { ok: false };
  const id = typeof result.data === "string" && /^(?:[a-f0-9-]{36}|[A-F0-9]{32})$/.test(result.data) ? result.data : undefined;
  revalidatePath("/finance");
  return { ok: true, id };
}
