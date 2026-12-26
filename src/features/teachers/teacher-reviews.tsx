import {AdminRecords} from "@/dashboards/admin/components/admin-records";
import {queueWindow} from "@/dashboards/admin/components/admin-list-query";
import {Evidence} from "./intake-panels";
import {sessionClient,ownerClient} from "@/lib/supabase/server";
import {ReviewForm} from "./review-form";
import {money,timestamp} from "./workspace";

type Entry={id:string;name:string;submitted:string;accepted:boolean|null;reason?:string;grade_name:string;subject_name:string;stage:string;
 evidence:string;description:string;title:string;revision:number;amount:number|null;approved:boolean|null;
 work_reference?:string;completion_evidence?:string;
 channel:string;suffix:string;verified:string|null;effective:string|null;current:boolean};
const channels:Record<string,string>={bank:"حساب بنكي",wallet:"محفظة",instapay:"إنستاباي"};

export async function extraGrades(){
 const rows=await (await sessionClient())?.rpc("specialization_history",{p_admin:false});
 if(!Array.isArray(rows?.data))return [];
 return (rows.data as Entry[]).filter(r=>r.accepted).map(r=>({id:"@"+r.id,name:r.grade_name+" · "+r.subject_name}));
}

export async function TeacherReviews({admin=false,area,query={}}:{query?:object;admin?:boolean;area?:"specialization"|"destination"|"content"}){
 const db=await sessionClient();
 if(!db)return null;
 const include = (kind: typeof area) => !area || area === kind;
 const [spec,pay,work,docs,grades,subjects]=await Promise.all([
   include("specialization") ? db.rpc("specialization_history",{p_admin:admin}) : null, include("destination") ? db.rpc("destination_history",{p_admin:admin}) : null,
   include("content") ? db.rpc("production_history",{p_admin:admin}) : null,admin?null:db.rpc("qualification_files",{p_admin:false}),
   admin?null:db.from("grades").select("id,name,stage_id"),admin?null:db.from("subjects").select("id,name").eq("active",true).order("position")
 ]);
 const visible=(rows:Entry[],scope:string)=>queueWindow(rows,query,scope,r=>[r.name,r.title,r.grade_name,r.subject_name].filter(Boolean).join(" "));
 const ids=admin&&Array.isArray(pay?.data)?visible(pay.data,"destination").rows.map(row=>row.id):[];
 const proofs=ids.length?await ownerClient()?.from("teacher_intake_records").select("reference,details").eq("kind","destination").in("reference",ids):null;
 const allowed=Object.keys(channels).filter(c=>process.env.TEACHER_DESTINATION_CHANNELS?.split(",").includes(c));
 const evidence:{key:string;approved:boolean}[]=Array.isArray(docs?.data)?docs.data.filter((f:{approved:boolean})=>f.approved):[];
 return <section className="soft-card grid min-w-0 gap-4 break-words p-4">
  <h2 className="font-bold">{area ? {specialization:"طلبات التخصص", content:"اعتماد إنتاج المحتوى", destination:"اعتماد وسائل استلام المستحقات"}[area] : "التخصصات وإنتاج المحتوى ووسائل الاستلام"}</h2>
  {!admin&&<>{evidence.length?<ReviewForm mode="specialization" label="طلب تخصص إضافي">
   <label>المرحلة والصف<select name="grade" required className="field">{grades?.data?.map(g=><option key={g.id} value={g.id}>{g.stage_id} · {g.name}</option>)}</select></label>
   <label>المادة<select name="subject" required className="field">{subjects?.data?.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
   <label>المستند المعتمد<select name="evidence" className="field" required>{evidence.map((f,i)=><option key={f.key} value={f.key}>مستند {i+1}</option>)}</select></label>
  </ReviewForm>:<p>يتطلب طلب التخصص مستند مؤهل معتمدًا.</p>}
  {allowed.length&&process.env.TEACHER_DESTINATION_KEY?<ReviewForm mode="destination" id={crypto.randomUUID()} label="تغيير وسيلة الاستلام">
   <p>يتطلب التغيير تطبيق مصادقة. تبقى الوسيلة الحالية حتى تفعيل البديلة.</p>
   <label>الوسيلة<select name="channel" className="field">{allowed.map(c=><option key={c} value={c}>{channels[c]}</option>)}</select></label>
   <label>اسم صاحب الحساب<input name="holder" className="field" required minLength={2} maxLength={160}/></label>
   <label>إثبات ملكية الوسيلة · PDF أو صورة حتى ٥ ميجابايت<input className="field" name="ownership" type="file" required accept="image/png,image/jpeg,application/pdf"/></label>
   <label>معرّف الاستلام فقط دون رقم بطاقة أو كلمة مرور<input className="field" dir="ltr" type="password" autoComplete="off" required name="destination" minLength={8} maxLength={100}/></label>
  </ReviewForm>:<p>تغيير وسيلة الاستلام ينتظر تهيئة الوسائل والتشفير.</p>}</>}
  {([["specialization",spec],["content",work],["destination",pay]] as const).map(([kind,res])=>{
   if(!res)return null;
   if(!Array.isArray(res.data))return <p key={kind} role="status">تعذر تحميل سجل {kind==="content"?"الإنتاج":kind==="destination"?"الاستلام":"التخصصات"}.</p>;
   const render=(r:Entry)=>{
    const status=kind==="content"?r.approved:r.accepted;
    return <article className="grid gap-2 border-t py-3" key={r.id}>
     <h3>{r.name} · {timestamp(r.submitted)}</h3>
     {kind==="specialization"?<p>{r.stage} · {r.grade_name} · {r.subject_name} <a className="underline" href={"/api/portal-file?key="+encodeURIComponent(r.evidence)}>عرض المؤهل</a></p>:
      kind==="content"?<p>{r.title} · نسخة {r.revision} · {r.work_reference} · {r.description} · {r.completion_evidence} {r.amount&&money(BigInt(r.amount))}</p>:
      <p>{channels[r.channel]} · <bdi>••••{r.suffix}</bdi> {r.effective&&"تاريخ النفاذ "+timestamp(r.effective)}</p>}
     <p>{status===false?"مرفوض أو مسحوب":r.current?"الوسيلة الحالية":status?"معتمد":kind==="destination"&&!r.verified?"بانتظار إعادة التحقق":"قيد المراجعة"} {r.reason}</p>
     {admin&&kind==="destination"&&proofs?.data?.filter(p=>p.reference===r.id).map(p=><div key={p.reference}>{p.details.holder} <Evidence kind="destination" id={r.id} item="ownership" label="إثبات الملكية"/></div>)}
     {admin&&status===null&&<ReviewForm mode={kind+"-review"} id={r.id} label="مراجعة الطلب">
      {kind==="content"&&<label>قيمة التعويض بالقروش عند الموافقة<input name="minor" className="field" type="number" min={1} max={999999999999}/></label>}
      {kind==="destination"&&<label>النفاذ بتوقيت القاهرة، فوري عند تركه فارغًا<input type="datetime-local" className="field" name="effective"/></label>}
     </ReviewForm>}
     {!admin&&kind==="destination"&&status===null&&<>
       {!r.verified&&<a href="/account/mfa" className="underline">أكّد هويتك برمز جديد ثم ارجع لحسابي خلال خمس دقائق</a>}
       <ReviewForm mode="identity" id={r.id} label="تأكيد هوية الطلب أو سحبه"><select className="field" aria-label="الإجراء" name="cancel" required defaultValue="">
        <option value="">اختر إجراء</option>{!r.verified&&<option value="no">إرسال الطلب بعد التحقق</option>}<option value="yes">سحب الطلب</option></select></ReviewForm>
     </>}
    </article>;
   };
   if(!admin)return (res.data as Entry[]).map(render);
   const list=visible(res.data,kind);
   return <AdminRecords key={kind} scope={kind} label={kind==="content"?"إنتاج المحتوى":kind==="destination"?"وسائل الاستلام":"التخصصات"}
    search="اسم المدرس أو وصف الطلب" total={list.total}
    columns={[{label:"المدرس",sort:"name"},{label:"الطلب"},{label:"التقديم"},{label:"الحالة"}]}
    rows={list.rows.map(r=>{
     const status=kind==="content"?r.approved:r.accepted;
     return {id:r.id,title:r.name,cells:[r.name,kind==="content"?r.title:kind==="destination"?channels[r.channel]:r.subject_name,timestamp(r.submitted),
       status===false?"مرفوض أو مسحوب":r.current?"الوسيلة الحالية":status?"معتمد":kind==="destination"&&!r.verified?"بانتظار إعادة التحقق":"قيد المراجعة"],details:render(r)};
    })}/>;
  })}
 </section>;
}
