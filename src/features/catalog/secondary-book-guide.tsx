import { schoolYear } from "@/features/structure/subject-catalog";

// Grade-level titles from the Ministry's 2026/27 general secondary book index.
// This reference never supplies grade links, enrollment eligibility or course filters.
const bookCodes: Record<string, readonly string[]> = {
  "secondary-2": ["math","pure-math","applied-math","physics","chemistry","history","geography","psychology","ict"],
  "secondary-3": ["pure-math","applied-math","physics","chemistry","biology","history","geography","statistics","ict","psychology"],
};

type GuideSubject = {
  id: string;
  name: string;
  subject_code?: string | null;
  name_en?: string | null;
  category?: string;
  active?: boolean;
};

export function SecondaryBookGuide({grade, subjects, offered, english}:{
  grade: string;
  subjects: readonly GuideSubject[];
  offered: readonly GuideSubject[];
  english: boolean;
}) {
  const codes = bookCodes[grade];
  if (schoolYear !== 2026 || !codes) return null;
  const available = new Set(offered.map(s => s.id));
  const titles = subjects.filter(s => s.active && s.category === "school" &&
    s.subject_code && codes.includes(s.subject_code) && !available.has(s.id));
  if (!titles.length) return null;

  return <section className="mt-6 space-y-3" aria-label="مواد أخرى في كتب الوزارة">
    <h2 className="text-lg font-bold">مواد أخرى في كتب الوزارة</h2>
    <p className="text-sm leading-7 text-muted-foreground">
      تختلف حسب الشعبة والمدرسة. للمعرفة فقط، والحجز غير متاح هنا.
    </p>
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {titles.map(s=><li key={s.id} className="soft-card min-w-0 p-4">
        <span className="font-bold">{s.name}</span>
        {english && s.name_en && <bdi lang="en" className="mt-1 block text-sm text-muted-foreground">{s.name_en}</bdi>}
      </li>)}
    </ul>
    <a className="inline-flex min-h-11 items-center text-sm text-primary underline" href="https://studentbooks.moe.gov.eg/Books/Books-sec/">كتب الوزارة للثانوي العام ٢٠٢٦ / ٢٠٢٧</a>
  </section>;
}
