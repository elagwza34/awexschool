"use server";

import { revalidatePath } from "next/cache";
import { getAccount, ownerClient, sessionClient } from "@/lib/supabase/server";

export async function changeEdition(_: string, form: FormData) {
  const value = (key: string) => String(form.get(key) ?? "").trim();
  const action = value("action");
  const writing = action === "save" || action === "submit";
  const account = await getAccount();
  if (!account?.roles.includes(writing ? "teacher" : "admin")) return "غير مصرح بهذا الإجراء.";
  const client = await sessionClient(true);
  if (!client) return "سجّل الدخول مرة أخرى.";
  const id = value("edition");
  let result;
  if (writing) {
    let units;
    try { units = JSON.parse(value("units")); } catch { return "راجع محتوى الوحدات."; }
    if (!Array.isArray(units)) return "راجع الوحدات.";
    const file=form.get("cover");
    if(file instanceof File && file.size){
      if(!units.length || !units[0] || typeof units[0]!=="object" || file.size>750000 || !/^[a-f0-9-]{36}$/.test(id)) return "أضف وحدة واختر صورة أقل من 750 كيلوبايت.";
      const {data:allowed}=await client.rpc("teacher_edition_grades");
      const history=await client.rpc("specialization_history",{p_admin:false});
      const extra=Array.isArray(history.data)&&history.data.some((r:{id:string;grade:string;accepted:boolean})=>
        r.accepted&&("@"+r.id===value("grade")||r.grade===value("grade")));
      if(!extra&&(!Array.isArray(allowed)||!allowed.includes(value("grade")))) return "الصف غير معتمد.";
      const bytes=Buffer.from(await file.arrayBuffer());
      const ext=bytes.subarray(0,8).toString("hex")==="89504e470d0a1a0a"?"png":
        bytes.subarray(0,3).toString("hex")==="ffd8ff"?"jpg":null;
      if(!ext || file.type!==(ext==="jpg"?"image/jpeg":"image/png")) return "الغلاف يجب أن يكون صورة PNG أو JPEG.";
      const key="course-covers/"+id+"-"+crypto.randomUUID()+"."+ext;
      const bucket=ownerClient()?.storage.from("course-covers");
      if(!bucket) return "تخزين الصور غير متاح.";
      const upload=await bucket.upload(key,bytes,{contentType:file.type,upsert:false});
      if(upload.error) return "تعذر رفع الغلاف.";
      units[0].cover="/"+key;
    }
    result = await client.rpc("save_course_edition", {
      p_id: id, p_course: value("course") || null, p_title: value("title"),
      p_description: value("description"), p_grade: value("grade"), p_track: value("track"),
      p_units: units, p_submit: action === "submit",
    });
  } else {
    if (!["approve", "reject", "publish"].includes(action)) return "قرار غير صالح.";
    result = await client.rpc("decide_course_edition", {
      p_id: id, p_action: action, p_reason: value("reason") || null,
    });
  }
  if (result.error || !result.data) return result.error?.code === "42501"
    ? "راجع صلاحيات الحساب والتفويض لهذا المقرر." : "تعذّر الحفظ. راجع بيانات النسخة وحالتها.";
  for (const path of ["/admin/catalog", "/teacher/courses", "/courses", "/student", "/student/courses"]) revalidatePath(path);
  revalidatePath("/courses/[id]", "page");
  return "تم الحفظ.";
}
