import "server-only";
import { isDeepStrictEqual } from "node:util";
import { matchesPrivateUploadOrigin } from "@/features/auth/private-upload-origin";
import { boundedBytes } from "@/lib/supabase/private-files";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";
import { refreshEditionPages } from "./edition-cache";

function reply(status: number, message: string, course?: string) {
  return Response.json({ message, course }, { status, headers: { "Cache-Control": "private, no-store" } });
}

const uncertain = "لم نتأكد من الحفظ. بياناتك ما زالت هنا. أعد المحاولة من نفس الصفحة.";
const conflict = "تغيرت حالة المقرر. احتفظ بنسخة من النصوص وراجع حالة المقرر قبل التعديل.";

export async function saveTeacherEdition(request: Request) {
  if (!matchesPrivateUploadOrigin(request)) return reply(403, "مصدر الطلب غير مسموح.");
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data;")) return reply(415, "صيغة الطلب غير مدعومة.");
  const size = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size < 1 || size > 6 * 1024 * 1024)
    return reply(413, "راجع حجم الغلاف ومحتوى المقرر.");
  try {
    const account = await getAccount();
    const client = await sessionClient(true);
    if (!account || !client) return reply(401, "سجّل الدخول في تبويب آخر ثم أعد المحاولة هنا.");
    if (!account.roles.includes("teacher")) return reply(403, "غير مصرح بهذا الإجراء.");
    const bytes = await boundedBytes(request, size);
    if (bytes instanceof Response) return reply(bytes.status, uncertain);
    const form = await new Response(new Uint8Array(bytes), { headers: { "Content-Type": type } }).formData();
    const value = (key: string) => String(form.get(key) ?? "").trim();
    const action = value("action");
    const id = value("edition");
    if (!["save", "submit"].includes(action) || !/^[a-f0-9-]{36}$/.test(id))
      return reply(400, "طلب حفظ غير صالح.");
    let units;
    try { units = JSON.parse(value("units")); } catch { return reply(400, "راجع محتوى الوحدات."); }
    if (!Array.isArray(units)) return reply(400, "راجع الوحدات.");
    const read = () => client.from("course_editions")
      .select("course_id,state,title,description,units,sequential,cover_path")
      .eq("author_id", account.user.id).eq("id", id).limit(1);
    const before = await read();
    if (before.error) return reply(503, uncertain);
    const existing = before.data?.[0];
    const course = value("course") || existing?.course_id || null;
    const submit = action === "submit";
    // The RPC strips these two fields from the first unit and stores them separately.
    const expected = structuredClone(units);
    if (expected[0] && typeof expected[0] === "object") {
      delete expected[0].sequential;
      delete expected[0].cover;
    }
    const matches = (row: typeof existing) => row && (!course || row.course_id === course)
      && row.state === (submit ? "review" : "draft") && row.title === value("title")
      && row.description === value("description") && isDeepStrictEqual(row.units, expected)
      && (units[0]?.sequential == null || row.sequential === units[0].sequential);
    // A response lost after commit must not resubmit an edition already in review.
    if (existing && existing.state !== "draft")
      return submit && matches(existing) ? reply(200, "تم الحفظ.", existing.course_id) : reply(409, conflict);
    if (existing && existing.course_id !== course) return reply(409, conflict);

    const file=form.get("cover");
    if(file instanceof File && file.size){
      if(!units.length || !units[0] || typeof units[0]!=="object" || file.size>750000 || !/^[a-f0-9-]{36}$/.test(id)) return reply(400, "أضف وحدة واختر صورة أقل من 750 كيلوبايت.");
      const {data:allowed}=await client.rpc("teacher_edition_grades");
      const history=await client.rpc("specialization_history",{p_admin:false});
      const extra=Array.isArray(history.data)&&history.data.some((r:{id:string;grade:string;accepted:boolean})=>
        r.accepted&&("@"+r.id===value("grade")||r.grade===value("grade")));
      if(!extra&&(!Array.isArray(allowed)||!allowed.includes(value("grade")))) return reply(400, "الصف غير معتمد.");
      const bytes=Buffer.from(await file.arrayBuffer());
      const ext=bytes.subarray(0,8).toString("hex")==="89504e470d0a1a0a"?"png":
        bytes.subarray(0,3).toString("hex")==="ffd8ff"?"jpg":null;
      if(!ext || file.type!==(ext==="jpg"?"image/jpeg":"image/png")) return reply(400, "الغلاف يجب أن يكون صورة PNG أو JPEG.");
      const key="course-covers/"+id+"-"+crypto.randomUUID()+"."+ext;
      const bucket=ownerClient()?.storage.from("course-covers");
      if(!bucket) return reply(400, "تخزين الصور غير متاح.");
      const upload=await bucket.upload(key,bytes,{contentType:file.type,upsert:false});
      if(upload.error) return reply(400, "تعذر رفع الغلاف.");
      units[0].cover="/"+key;
    }
    const result = await client.rpc("save_course_edition", {
      p_id: id, p_course: course, p_title: value("title"),
      p_description: value("description"), p_grade: value("grade"), p_track: value("track"),
      p_units: units, p_submit: action === "submit",
    });
    if (result.error || !result.data) {
      if (result.error?.code === "42501") return reply(403, "راجع اعتماد الصف والتخصص وصلاحية تعديل المقرر.");
      if (result.error?.message === "stale edition") return reply(409, conflict);
      if (result.error?.code === "P0001") return reply(422, "راجع بيانات المقرر وعناوين الوحدات والدروس ومحتواها.");
      return reply(503, uncertain);
    }
    const after = await read();
    const saved = after.data?.[0];
    if (after.error || !saved || saved.course_id !== result.data || !matches(saved)
      || (units[0]?.cover && saved.cover_path !== units[0].cover)) return reply(503, uncertain);
    refreshEditionPages();
    return reply(200, "تم الحفظ.", saved.course_id);
  } catch {
    return reply(503, uncertain);
  }
}
