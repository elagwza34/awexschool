import {studentContext} from "@/features/enrollments/student-study";
import {TermForm} from "@/features/finance/term-form";
import {StudyPage,StudyList} from "../study-list";
type Subscription={kind:"remedial"|"course"|"group";title:string;starts_at:string;ends_at:string;state:string};
const date=new Intl.DateTimeFormat("ar-EG",{timeZone:"Africa/Cairo"});
const states:Record<string,string>={active:"نشط",expired:"منتهٍ",pending:"قيد المراجعة",revoked:"متوقف",cancelled:"ملغى"};
export default async function Subscriptions() {
  const {db}=await studentContext();
  const [offers,catalog]=await Promise.all([db?.rpc("term_catalog"),db?.rpc("finance_catalog")]);
  const rows:Subscription[]|null=!catalog?.error&&Array.isArray(catalog?.data?.subscriptions)?catalog?.data.subscriptions:null;
  return <StudyPage title="الحجز والاشتراكات" href="/account?portal=student#payments" label="طلباتي ومدفوعاتي">
    <h2 className="font-bold">اشتراكاتي</h2>
    <StudyList items={rows} empty="ليس لديك اشتراكات بعد.">
      {s=><article key={JSON.stringify(s)} className="soft-card space-y-2 p-4"><h3 className="font-bold">{{remedial:"تقوية",course:"مقرر",group:"مجموعة"}[s.kind]} · {s.title}</h3>
        <p>{states[s.state]??"راجع تفاصيل الطلب"}</p>
        <p>{date.format(new Date(s.starts_at))} – {date.format(new Date(s.ends_at))}</p></article>}
    </StudyList>
    <h2 className="font-bold">حجز جديد</h2>
    {offers?.error||!Array.isArray(offers?.data)?<p role="alert">تعذّر تحميل الباقات.</p>:
      offers.data.length?<TermForm packages={offers.data} admin={false}/>:<p>لا توجد باقات منشورة حاليًا.</p>}
  </StudyPage>;
}
