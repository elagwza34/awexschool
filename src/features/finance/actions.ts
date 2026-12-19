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
    if (field.kind === "boolean" && value !== "yes" && value !== "no") return { ok: false };
    if (field.kind === "date") {
      const timestamp = value ? parseOperationTime(value) : null;
      if (!timestamp && (value || !field.optional)) return { ok: false };
      args[field.key] = timestamp;
    } else {
      args[field.key] = field.kind === "boolean" ? value === "yes" : value || null;
    }
  }
  if (operation.name === "finance_settle_payment" && args.p_confirm &&
      !/^[1-9]\d{0,18}$/.test(String(args.p_verified_minor))) return { ok: false };
  if (operation.name === "finance_agreement") {
    if (!/^[1-9]\d{0,18}$/.test(String(args.p_fixed)) || args.p_teacher === account.user.id ||
        Date.parse(String(args.p_start)) <= Date.now() ||
        (args.p_end && Date.parse(String(args.p_end)) <= Date.parse(String(args.p_start)))) return { ok:false };
    args.p_mode = "fixed";
    args.p_rate = null;
  }
  const result = await client.rpc(operation.name,args);
  if (result.error) return { ok: false };
  if (result.data === false) return { ok: false, unchanged: true };
  const id = typeof result.data === "string" && /^(?:[a-f0-9-]{36}|[A-F0-9]{32})$/.test(result.data) ? result.data : undefined;
  revalidatePath("/finance");
  if (account.roles.includes("student")) revalidatePath("/account");
  return { ok: true, id };
}

export type PeriodReview = {
  course: string; start: string; end: string;
  summary?: Record<string, string | boolean | number>; error?: string; closed?: boolean;
};

export async function reviewPeriod(last: PeriodReview, form: FormData): Promise<PeriodReview> {
  const account = await getAccount();
  const client = await sessionClient(true);
  if (!client || !account?.roles.includes("admin")) redirect("/account");
  const value = (name: string) => String(form.get(name) ?? "").trim();
  const state = { course: value("course"), start: value("start"), end: value("end") };
  const args = { p_course: state.course, p_start: parseOperationTime(state.start), p_end: parseOperationTime(state.end) };
  if (!args.p_start || !args.p_end || args.p_start >= args.p_end || !state.course)
    return { ...state, error: "راجع المقرر وحدود الفترة بتوقيت القاهرة." };
  if (value("action") === "close") {
    if (!last?.summary || last.course !== state.course || last.start !== state.start || last.end !== state.end ||
        !value("reason") || value("confirm") !== "on") return { ...state, error: "راجع الفترة وطابق الأرقام أولًا." };
    const result = await client.rpc("finance_close_period", {
      ...args, p_expected: last.summary, p_reason: value("reason"),
    });
    if (result.error || !result.data) return { ...state, error: "لم تُغلق الفترة. أعد المطابقة وتحقق من التفويض." };
    revalidatePath("/finance");
    return { ...state, summary: last.summary, closed: true };
  }
  const { data, error } = await client.rpc("finance_period_preview", args);
  if (error || !data) return { ...state, error: "تحقق من التفويض وامتداد الفترة من آخر إغلاق حتى تاريخ مضى." };
  return { ...state, summary: data, closed: data.closed };
}

export async function recordTransfer(_previous: string, form: FormData): Promise<string> {
  const denied = "لم تُسجل النتيجة. راجع التفويض والمبلغ والرسوم وحالة التحويل.";
  if (!(await getAccount())?.roles.includes("admin")) return denied;
  const phase = form.get("phase");
  if (phase !== "confirmed" && phase !== "unknown") return denied;
  const result = await (await sessionClient(true))?.rpc("record_transfer_evidence", {
    p_payout: form.get("payout"), p_phase: phase, p_reference: form.get("reference"), p_reason: form.get("reason"),
    p_fee: form.get("fee"), p_net: form.get("net"), p_bearer: form.get("bearer"),
  });
  if (result?.data !== true || result.error) return denied;
  revalidatePath("/finance");
  revalidatePath("/teacher/finance");
  return phase === "unknown" ? "قيد المصالحة. لا تكرر التحويل." : "سُجل إثبات الصرف.";
}
