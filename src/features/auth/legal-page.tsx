import Link from "next/link";

export function LegalPage({ title, sections }: {
  title: string;
  sections: readonly (readonly [string, React.ReactNode])[];
}) {
  return (
    <article lang="ar" dir="rtl" className="mx-auto max-w-3xl px-5 py-10 leading-8">
      <p className="text-sm text-muted-foreground">LiveSchool · 18 ديسمبر 2026</p>
      <h1 className="my-5 text-3xl font-bold">{title}</h1>
      {sections.map(([heading, body]) => (
        <section key={heading} className="border-t py-5">
          <h2 className="mb-1 text-lg font-bold">{heading}</h2>
          <p>{body}</p>
        </section>
      ))}
      <Link href="/login" className="underline">العودة إلى تسجيل الدخول</Link>
    </article>
  );
}
