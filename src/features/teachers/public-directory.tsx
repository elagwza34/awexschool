"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { LiveTeacherPhoto } from "@/shared/components/live-teacher-photo";

type PublicTeacher = {
  id: string;
  name: string;
  subject: string;
  gradeIds: string[];
  bio: string | null;
  photo: string | null;
};

const pageSize = 12;
type Option = { id: string; name: string };

export function PublicDirectory({ teachers, stages, grades }: {
  teachers: PublicTeacher[];
  stages: Option[];
  grades: (Option & { stage_id: string })[];
}) {
  const results = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState("");
  const [grade, setGrade] = useState("");
  const [subject, setSubject] = useState("");
  const [page, setPage] = useState(1);
  const subjects = [...new Set(teachers.map(t => t.subject).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "ar"));
  const assigned = new Set(teachers.flatMap(t => t.gradeIds));
  const available = grades.filter(g => assigned.has(g.id));
  const years = available.filter(g => !stage || g.stage_id === stage);
  const eligible = new Set(years.filter(g => !grade || grade === g.id).map(g => g.id));
  const filtered = teachers.filter(t => (!subject || t.subject === subject) &&
    ((!stage && !grade) || t.gradeIds.some(id => eligible.has(id))));
  const pages = Math.ceil(filtered.length / pageSize);
  const current = Math.min(page, Math.max(1, pages));
  const visible = filtered.slice((current - 1) * pageSize, current * pageSize);
  function changePage(next: number) {
    setPage(next);
    results.current?.focus({ preventScroll: true });
    results.current?.scrollIntoView({ block: "start" });
  }

  return <>
    <div className="mb-6 grid gap-4 sm:grid-cols-3">
      <label className="grid min-w-0 gap-2 font-semibold">
        المرحلة الدراسية
        <select className="field min-w-0" value={stage} disabled={!available.length}
          onChange={event => { setStage(event.target.value); setGrade(""); setPage(1); }}>
          <option value="">كل المراحل</option>
          {stages.filter(s => available.some(g => g.stage_id === s.id)).map(s =>
            <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-2 font-semibold">
        السنة الدراسية
        <select className="field min-w-0" value={grade} disabled={!years.length}
          onChange={event => { setGrade(event.target.value); setPage(1); }}>
          <option value="">كل الصفوف</option>
          {years.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-2 font-semibold">
        المادة
        <select className="field min-w-0" value={subject}
          onChange={event => { setSubject(event.target.value); setPage(1); }}>
          <option value="">كل المواد</option>
          {subjects.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
    </div>
    <p role="status" className="sr-only">عدد المدرسين {filtered.length} {pages > 0 && `الصفحة ${current} من ${pages}`}</p>
    {visible.length ? <div ref={results} tabIndex={-1} className="grid scroll-mt-28 gap-5 outline-none sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
    </div> : <p className="soft-card p-5">لا يوجد مدرسون مطابقون للاختيارات الحالية.</p>}
    {pages > 1 && <nav aria-label="صفحات المدرسين" className="mt-7 flex items-center justify-center gap-4">
      <button type="button" disabled={current === 1} onClick={() => changePage(current - 1)}
        className="flex min-h-11 items-center gap-2 rounded-lg border bg-white px-3 font-semibold enabled:hover:bg-accent disabled:opacity-40">
        <ArrowRight aria-hidden="true" size={18} /> السابق
      </button>
      <span className="text-sm font-semibold">{current} من {pages}</span>
      <button type="button" disabled={current === pages} onClick={() => changePage(current + 1)}
        className="flex min-h-11 items-center gap-2 rounded-lg border bg-white px-3 font-semibold enabled:hover:bg-accent disabled:opacity-40">
        التالي <ArrowLeft aria-hidden="true" size={18} />
      </button>
    </nav>}
  </>;
}
