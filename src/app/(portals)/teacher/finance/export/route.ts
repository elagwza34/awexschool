import { getAccount, sessionClient } from "@/lib/supabase/server";
import { statementCsv, statementTotals } from "@/features/finance/teacher-statement";

export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  const account = await getAccount();
  if (!account?.roles.includes("teacher")) return new Response(null, { status: 403, headers });
  const result = await (await sessionClient())?.rpc("teacher_earning_entries");
  if (result?.error || !Array.isArray(result?.data) || !statementTotals(result.data))
    return new Response(null, { status: 503, headers });
  return new Response(statementCsv(result.data), { headers: {
    ...headers, "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="teacher-statement.csv"',
  } });
}
