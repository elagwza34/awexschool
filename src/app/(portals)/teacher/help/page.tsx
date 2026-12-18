import Link from "next/link";

export default function TeacherHelp() {
  return <main id="main-content" className="dashboard-width space-y-4 py-5">
    <h1 className="text-2xl font-bold">المساعدة</h1>
    {[
      ["لماذا لا يظهر رابط الاجتماع؟", "اختر الحصة أثناء موعدها. إذا لم تظهر، راجع إسناد الحصة مع الإدارة.", "/teacher/sessions"],
      ["كيف أراجع واجبًا؟", "اختر أعمال للمراجعة. تظهر تسليمات الطلاب المسندين إليك فقط.", "/teacher/reviews"],
      ["كيف أتابع مستحقاتي؟", "راجع سجل الحصص وكشف المستحقات. تتولى الإدارة الصرف.", "/teacher/finance"],
      ["تحتاج مساعدة إضافية؟", "تواصل مع فريق المدرسة واذكر عنوان الحصة وتاريخها دون إرسال كلمات مرور أو أكواد.", "/contact"],
    ].map(([title, description, href]) => <article key={href} className="soft-card p-4">
      <Link className="inline-flex min-h-11 items-center font-bold text-primary underline" href={href}>{title}</Link>
      <p>{description}</p>
    </article>)}
  </main>;
}
