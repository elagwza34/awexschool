import { matchesPrivateUploadOrigin } from "@/features/auth/private-upload-origin";
import { boundedBytes } from "@/lib/supabase/private-files";
import { getAccount, sessionClient } from "@/lib/supabase/server";
import { examId } from "./access";
import { bankProblem } from "./bank-validation";

function reply(status: number, message: string, id?: string) {
  return Response.json({ message, id }, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function saveExamBank(request: Request) {
  if (!matchesPrivateUploadOrigin(request)) return reply(403, "مصدر غير مسموح.");
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return reply(415, "صيغة غير مدعومة.");
  const size = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size < 1 || size > 1024 * 1024)
    return reply(413, "قسّم الأسئلة إلى مجموعات أصغر.");
  const account = await getAccount();
  if (!account) return reply(401, "سجّل الدخول في تبويب آخر ثم أعد الحفظ هنا.");
  if (!account.roles.some(role => role === "teacher" || role === "admin")) return reply(403, "غير مصرح بحفظ الأسئلة.");
  const bytes = await boundedBytes(request, size);
  if (bytes instanceof Response) return reply(bytes.status, "تعذّر قراءة الطلب.");
  let data;
  try { data = JSON.parse(bytes.toString("utf8")); } catch { return reply(400, "تعذّر قراءة الأسئلة."); }
  const name = typeof data?.title === "string" ? data.title.trim() : "";
  const category = typeof data?.category === "string" ? data.category.trim() : "";
  if (!name || (account.roles.includes("teacher") && !account.roles.includes("admin") && !category))
    return reply(400, "أكمل الاسم والتصنيف.");
  const title = category ? category + " · " + name : name;
  if (title.length > 160) return reply(400, "اختصر اسم المجموعة والتصنيف.");
  const problem = bankProblem(data.questions);
  if (problem) return reply(422, problem);
  const client = await sessionClient(true);
  if (!client) return reply(503, "تعذّر الاتصال بخدمة الحفظ.");
  const result = await client.rpc("save_private_exam_bank", { p_title: title, p_questions: data.questions });
  if (result.error?.code === "42501") return reply(403, "راجع صلاحية الحساب لحفظ الأسئلة.");
  if (result.error?.code === "22023") return reply(422, "راجع عدد الأسئلة وحجم النصوص وقسّم المجموعة عند الحاجة.");
  if (result.error || typeof result.data !== "string" || !examId.test(result.data))
    return reply(503, "لم يتأكد الحفظ. أعد المحاولة من نفس الصفحة.");
  return reply(200, "تم حفظ الأسئلة في بنكك الخاص.", result.data);
}
