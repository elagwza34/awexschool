"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { LiveTeacherPhoto } from "@/shared/components/live-teacher-photo";

type PublicTeacher = {
  id: string;
  name: string;
  subject: string;
  bio: string | null;
  photo: string | null;
};

export function PublicDirectory({ teachers }: { teachers: PublicTeacher[] }) {
  const [subject, setSubject] = useState("");
  const subjects = [...new Set(teachers.map(t => t.subject).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "ar"));
  const visible = subject ? teachers.filter(t => t.subject === subject) : teachers;

  return <>
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <label className="flex w-full items-center gap-3 font-semibold sm:w-auto">
        المادة
        <select className="field min-w-0 flex-1 sm:min-w-64" value={subject}
          onChange={event => setSubject(event.target.value)}>
          <option value="">كل المواد</option>
          {subjects.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <Link href="/teachers/apply" className="inline-flex min-h-11 items-center font-bold text-primary underline">انضم كمدرس</Link>
    </div>
    <p role="status" className="sr-only">عدد المدرسين المعروضين {visible.length}</p>
    {visible.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {visible.map(teacher => (
        <Link key={teacher.id} href={`/teachers/${teacher.id}`}
          className="soft-card group flex min-w-0 flex-col break-words p-3 text-center transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
          <LiveTeacherPhoto square name={teacher.name} path={teacher.photo} />
          <h2 className="mt-4 text-lg font-bold">{teacher.name}</h2>
          <p className="mt-1 text-sm font-semibold text-primary">{teacher.subject || "التخصص غير محدد"}</p>
          <p className="mx-2 my-3 line-clamp-2 min-h-12 text-sm leading-6 text-muted-foreground">{teacher.bio}</p>
          <span className="mt-auto flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent text-sm font-bold text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
            عرض ملف المدرس <ArrowLeft aria-hidden="true" className="size-4" />
          </span>
        </Link>
      ))}
    </div> : <p className="soft-card p-5">لا يوجد مدرسون متاحون حاليًا.</p>}
  </>;
}
