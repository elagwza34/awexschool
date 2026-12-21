"use server";
import {getAccount,ownerClient,sessionClient} from "@/lib/supabase/server";
import {revalidatePath} from "next/cache";
import {readTeacherSessionAccount} from "./teacher-session";
import {intakeFiles} from "./intake-files";

const invalid="راجع البيانات وحالة الطلب وصلاحية الحساب.";
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export async function recordIntake(_:string,form:FormData){
  const owner=ownerClient(),db=await sessionClient();
  const read=(key:string)=>String(form.get(key)??"").trim();
  const reference=read("reference"),kind=read("kind");
  if(!owner||!db||!uuid.test(reference)||!["identity","review","verified"].includes(kind))return invalid;
  const user=await readTeacherSessionAccount(db,true);
  if(!user)return invalid;
  const actor=user.user.id;
  if(kind!=="identity"&&!user.roles.includes("admin"))return invalid;
  const app=await owner.from("teacher_applications").select("status,teacher_user_id").eq("id",reference).maybeSingle();
  if(app.error||app.data?.status!=="accepted"||app.data.teacher_user_id)return invalid;
  const records=await owner.from("teacher_intake_records").select("actor,kind,created_at").eq("reference",reference);
  const source=records.data?.find(r=>r.kind==="application");
  if(records.error||!source)return invalid;
  const existing=records.data?.find(r=>r.kind===kind);
  if(existing&&kind!=="verified"){
    if(kind!=="identity"||existing.actor!==actor||actor!==source.actor)return invalid;
    revalidatePath("/account/teacher");
    return "تم الحفظ.";
  }
  let details:Record<string,string>;
  let files={};
  if(kind==="identity"){
    const review=records.data?.find(r=>r.kind==="review");
    if(actor!==source.actor||!review||review.created_at!==read("version")||read("agree")!=="yes")return invalid;
    const name=read("official");
    if(name.split(/\s+/).length<4||name.length>160||name.includes("@"))return "اكتب الاسم الرباعي الرسمي كاملًا كما في بطاقة الهوية.";
    const docs=await intakeFiles(form,["card","degree","experienceProof","training"]);
    if(!docs?.card||!docs.degree)return "تعذّر قراءة المرفقات. راجع البطاقة والمؤهل وأي ملفات إضافية. الصيغ المقبولة PDF أو JPEG أو PNG، بإجمالي ٥ ميجابايت.";
    files=docs;
    details={name,formVersion:"2",acceptedVersion:review.created_at,...Object.fromEntries(Object.keys(docs).map(key=>[key,"yes"]))};
  }else if(kind==="review"){
    const agreement=read("agreement"),interview=read("interview");
    if(!agreement||agreement.length>8000||!interview||interview.length>1500)return invalid;
    details={agreement,interview};
  }else{
    if(!records.data?.some(r=>r.kind==="identity"&&r.actor===source.actor)||read("checked")!=="yes"||
        !/^\d{4}-\d\d-\d\d$/.test(read("start")))return invalid;
    const grades = form.getAll("grade").map(String);
    if (!grades.length || grades.length > 20 || (read("restricted") && read("confirmScope") !== "yes")) return invalid;
    const { data, error } = await db.rpc("approve_teacher_documents", {
      p_application: reference, p_start: read("start"), p_grades: grades,
    });
    if (error || data !== source.actor) {
      if (error?.message === "grade_scope_changed") return "تغيرت الصفوف المتاحة. حدّث الصفحة وراجع الصفوف.";
      if (error?.message === "missing_evidence") return "راجع مستندات الهوية والمؤهل ونسخة الاتفاقية.";
      return "تعذّر تأكيد التفعيل. حدّث الصفحة وراجع حالة الطلب والحساب قبل المحاولة مرة أخرى.";
    }
    for (const path of ["/admin/people","/admin","/admin/approvals","/account","/account/teacher","/teacher","/teachers"]) revalidatePath(path);
    return "تم تفعيل حساب المدرس.";

  }
  const result=await owner.from("teacher_intake_records").insert({kind,actor,reference,details,files});
  if(kind==="identity"){
    const saved=await owner.from("teacher_intake_records").select("actor").eq("reference",reference)
      .eq("kind","identity").maybeSingle();
    if(saved.error||saved.data?.actor!==actor)return "تعذّر تأكيد حفظ المستندات. حدّث الصفحة ثم أعد المحاولة إذا ظهر النموذج.";
  }else if(result.error)return "لم يتم الحفظ. حدّث الصفحة وراجع حالة الطلب.";
  for(const path of ["/account","/teachers/apply","/account/teacher","/admin/people","/admin","/admin/approvals"])revalidatePath(path);
  return "تم الحفظ.";
}

export async function readIntakeEvidence(kind:string,reference:string,item:string){
  const account=await getAccount(),owner=ownerClient();
  if(!account?.roles.includes("admin")||!owner||!uuid.test(reference)||
    !["identity","destination","application"].includes(kind)||
    !["card","degree","experienceProof","training","photo","cv","ownership","national"].includes(item))return null;
  if(kind==="destination"){
    const db=await sessionClient();
    const history=await db?.rpc("destination_history",{p_admin:true});
    if(!Array.isArray(history?.data)||!history.data.some(r=>r.id===reference))return null;
  }
  const result=await owner.from("teacher_intake_records").select("files").eq("kind",kind).eq("reference",reference).maybeSingle();
  if(result.error||!result.data)return null;
  const access=await owner.from("teacher_intake_access").insert({kind,reference,item,reviewer:account.user.id});
  if(access.error)return null;
  return result.data.files[item] as {ext:string;body:string}|undefined;
}
