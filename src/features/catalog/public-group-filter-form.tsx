"use client";

import { fitsGrade, type SubjectScope } from "@/features/structure/subject-catalog";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/shared/components/ui/button";
import { publicGroupWeekdays, type PublicGroupFilters } from "./public-groups-data";
import { courseTrackLabels } from "./types";

type Option = { id: string; name: string };

export function PublicGroupFilterForm({ stages, grades, subjects, filters }: {
  stages: Option[];
  grades: (Option & { stage_id: string })[];
  subjects: (Option & SubjectScope)[];
  filters: PublicGroupFilters;
}) {
  const [stage, setStage] = useState(filters.stage ?? "");
  const [grade, setGrade] = useState(filters.grade ?? "");
  const [system,setSystem] = useState(filters.track ?? "");
  const fields = [
    { key: "subject", label: "المادة", options: subjects.filter(s=>!grade||!s.category||s.category==="custom"||fitsGrade(s,grade,system)) },
    { key: "track", label: "المسار", options: Object.entries(courseTrackLabels).map(([id, name]) => ({ id, name })) },
    { key: "day", label: "اليوم", options: publicGroupWeekdays.map((name, index) => ({ id: String(index + 1), name })) },
  ] as const;

  return (
    <form action="/groups" method="get" aria-label="تصفية المجموعات" className="soft-card mb-5 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
      <label className="grid min-w-0 gap-2 text-sm font-semibold">
        المرحلة التعليمية
        <select className="field" name="stage" value={stage} onChange={(event) => {
          setStage(event.target.value);
          setGrade("");
        }}>
          <option value="">كل المراحل</option>
          {stages.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-2 text-sm font-semibold">
        الصف الدراسي
        <select className="field" name="grade" value={grade} onChange={(event) => setGrade(event.target.value)}>
          <option value="">كل الصفوف</option>
          {grades.filter(({ stage_id }) => !stage || stage_id === stage).map(({ id, name }) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
      </label>
      {fields.map(({ key, label, options }) => (
        <label key={key} className="grid min-w-0 gap-2 text-sm font-semibold">
          {label}
          <select className="field" name={key} onChange={key==="track"?e=>setSystem(e.target.value):undefined} defaultValue={filters[key] ?? ""}>
            <option value="">الكل</option>
            {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      ))}
      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-5">
        <Button type="submit">عرض النتائج</Button>
        {Object.values(filters).some(Boolean) && <Button variant="outline" asChild><Link href="/groups">مسح الفلاتر</Link></Button>}
      </div>
    </form>
  );
}
