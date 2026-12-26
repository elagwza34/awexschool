import Link from "next/link";

import { BadgeCheck, ArrowLeft, BookOpen, GraduationCap } from "lucide-react";
import { getAccount } from "@/lib/supabase/server";
import { Breadcrumbs, SectionHeading } from "@/shared/components/shared";
import { PublishedCourseCard } from "@/shared/components/published-course-card";
import { LiveTeacherPhoto } from "@/shared/components/live-teacher-photo";
import { IntroPlayer } from "./player";

export type PublicTeacherCard = {
  user_id: string;
  full_name: string;
  subject: string;
  bio: string | null;
  experience_years: number | null;
  qualification: string | null;
  portrait_path: string | null;
  method: string | null;
  specialties: string[];
  grades: string[];
  stages: string[];
  video: string | null;
  courses: {
    id: string;
    title: string;
    track: string;
    cover_path: string | null;
    description: string | null;
    grade: string;
    stage: string;
    subject: string;
  }[];
  services: { id: string; title: string; subject: string; grade: string; end: string }[];
};
const origin = "https://liveschool.awexen.com";
export const profileUrl = (id: string) => origin + "/teachers/" + id;
function photo(path: string | null) {
  if (!path || !/^\/teachers\/[a-z0-9-]+\.webp$/.test(path)) return;
  return path.replace(/^\/teachers\/u-([a-f0-9-]{36})\.webp$/, "/api/teacher-photo/$1");
}
export function profileMetadata(p: PublicTeacherCard) {
  const image = photo(p.portrait_path);
  const title = p.full_name + " | " + p.subject,
    description = (p.bio || [p.subject, ...p.stages, p.qualification].filter(Boolean).join(" · ")).slice(0, 160);
  const url = profileUrl(p.user_id);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "profile" as const, images: image ? [origin + image] : [] },
  };
}
const button =
  "inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-primary px-5 py-2 font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-4";
export async function Profile({ p }: { p: PublicTeacherCard }) {
  const image = photo(p.portrait_path);
  const roles = p.services.length ? (await getAccount())?.roles : undefined;
  const parent = roles?.includes("parent") && !roles.includes("student");
  const parts = (p.bio ?? "").split(/\n+/).filter(Boolean);
  const intro = parts[0]?.length > 210 ? "" : parts.shift();
  const schema = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url: profileUrl(p.user_id),
    mainEntity: {
      "@type": "Person",
      name: p.full_name,
      jobTitle: p.subject,
      image: image ? origin + image : undefined,
      description: p.bio || undefined,
    },
  };
  return (
    <div className="container-shell space-y-8 py-6 pb-16 [overflow-wrap:anywhere]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
      />
      <Breadcrumbs items={[{ label: "مدرسونا", href: "/teachers" }, { label: p.full_name }]} />
      <article
        className={
          "grid items-center gap-5 rounded-3xl border border-emerald-900/10 bg-gradient-to-bl from-emerald-50 via-white to-white p-5 shadow-sm md:p-8 lg:gap-x-10 " +
          (p.video ? "lg:grid-cols-2" : "lg:grid-cols-[1fr_auto]")
        }
      >
        <div className="grid min-w-0 gap-5">
          <div className="flex items-center gap-4">
            <LiveTeacherPhoto path={p.portrait_path} name={p.full_name} />
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 text-sm font-bold text-primary">
                <BadgeCheck size={17} />
                مدرّس معتمد
              </span>
              <h1 className="my-1 text-2xl font-extrabold leading-relaxed text-emerald-950 md:text-4xl">
                {p.full_name}
              </h1>
              <p className="font-bold text-primary">{[p.subject, ...p.stages].join(" · ")}</p>
            </div>
          </div>
          {intro && <p className="max-w-2xl leading-8 text-slate-700">{intro}</p>}
          <div className="flex flex-wrap gap-4 text-sm font-bold text-emerald-900">
            {p.experience_years !== null && (
              <span className="inline-flex items-center gap-2">
                <GraduationCap size={19} />
                سنوات الخبرة · {p.experience_years}
              </span>
            )}
            {!!p.courses.length && (
              <span className="inline-flex items-center gap-2">
                <BookOpen size={18} />
                المقررات المنشورة · {p.courses.length}
              </span>
            )}
          </div>
        </div>
        {p.video && (
          <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <IntroPlayer id={p.video} poster={image} />
          </div>
        )}
        <nav className="flex flex-wrap items-center gap-4">
          <Link className={button} href={p.courses.length ? "#courses" : "/courses"}>
            استعرض المقررات المتاحة
            <ArrowLeft size={18} />
          </Link>
          {!!p.services.length && (
            <a className="font-bold text-primary underline" href="#remedial">
              استعرض فصول التقوية
            </a>
          )}
        </nav>
      </article>
      <div className="grid gap-7 border-b pb-7 md:grid-cols-2">
        {parts.length > 0 && (
          <section>
            <SectionHeading title="عن المدرّس" />
            <p className="whitespace-pre-line leading-8">{parts.join("\n")}</p>
          </section>
        )}
        {p.method && (
          <section>
            <SectionHeading title="منهجية التدريس" />
            <p className="whitespace-pre-line leading-8">{p.method}</p>
          </section>
        )}
        {p.qualification && (
          <section>
            <SectionHeading title="المؤهلات الأكاديمية" />
            <p className="leading-8">{p.qualification}</p>
          </section>
        )}
        {!!(p.grades.length || p.specialties.length) && (
          <section>
            <SectionHeading title="التخصصات والصفوف الدراسية" />
            <ul className="flex flex-wrap gap-2">
              {[...new Set([...p.grades, ...p.specialties])].map((x) => (
                <li className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-950" key={x}>
                  {x}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <section id="courses" className="scroll-mt-28">
        <SectionHeading
          title="المقررات المتاحة"
          href="/courses"
          linkLabel="كل المقررات"
          description="تُحدّد المجموعة والمدرّس عند التوزيع وفقًا للأهلية والمواعيد والأماكن المتاحة."
        />
        {p.courses.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {p.courses.map((c) => (
              <PublishedCourseCard
                headingLevel={3}
                key={c.id}
                course={c}
                grade={[c.subject, c.stage, c.grade].filter(Boolean).join(" · ")}
                actions={
                  <Link
                    className="inline-flex min-h-11 items-center font-bold text-primary"
                    href={"/courses/" + c.id}
                  >
                    عرض تفاصيل المقرر
                  </Link>
                }
              />
            ))}
          </div>
        ) : (
          <p>لا توجد مقررات منشورة حاليًا.</p>
        )}
      </section>
      {!!p.services.length && (
        <section id="remedial" className="scroll-mt-28">
          <SectionHeading
            title="فصول التقوية"
            description="الحجز متاح للأعضاء المؤهلين من خلال حساب الطالب أو ولي الأمر."
          />
          <ul className="divide-y">
            {p.services.map((r) => (
              <li className="flex flex-wrap items-center justify-between gap-3 py-4" key={r.id}>
                <div>
                  <h3 className="font-bold">{r.title}</h3>
                  <p>
                    تقوية جماعية · {r.subject} · {r.grade} {r.end && " · حتى " + r.end}
                  </p>
                </div>
                <Link
                  className={button}
                  href={(parent ? "/parent" : "/student") + "/remedial-classes?class=" + r.id}
                >
                  استعرض فصول التقوية
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
