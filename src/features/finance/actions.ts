"use server";

import { redirect } from "next/navigation";
import { getAccount, sessionClient } from "@/features/auth/supabase-server";
import { financialOperations } from "./operations";

export async function runFinance(form: FormData) {
  const [account, client] = await Promise.all([getAccount(), sessionClient(true)]);
  if (!account || !client) redirect("/login?next=%2Ffinance");
  const operation = financialOperations.find(({ name }) => name === form.get("operation"));
  if (!operation) redirect("/finance?status=failed");
  const args: Record<string,string | boolean | null> = {};
  for (const field of operation.fields) {
    const input = form.get(field.key);
    const value = typeof input === "string" ? input.trim() : "";
    args[field.key] = field.kind === "boolean" ? value === "yes" : value || null;
  }
  const result = await client.rpc(operation.name,args);
  const status = result.error ? "failed" : "saved";
  const id = typeof result.data === "string" && /^(?:[a-f0-9-]{36}|[A-F0-9]{32})$/.test(result.data) ? "&record="+result.data : "";
  redirect(`/finance?status=${status}${id}`);
}
