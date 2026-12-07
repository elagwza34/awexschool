import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/shared/utils/class-names";
import { storagePublicUrl } from "@/shared/utils/storage-urls";
import { CourseCoverLink } from "./course-cover-link";

export function PublishedCourseCard({ course, grade, cover, actions, headingLevel = 2 }: {
  course: { id: string; title: string; description: string | null; track: string; cover_path?: string | null };
  grade?: string;
  cover?: string;
  actions?: ReactNode;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const coverPath = storagePublicUrl(cover ?? course.cover_path ?? null);
  const metadata = [grade, course.track === "languages" ? "لغات" : "عربي"].filter(Boolean).join(" · ");
  const href = `/courses/${course.id}`;
  return (
    <div className={cn("soft-card flex h-full flex-col", !actions && "hover:border-primary", !actions && coverPath && "overflow-hidden")}>
      {!actions && coverPath ? (
        <CourseCoverLink href={href} coverUrl={coverPath} title={course.title} metadata={metadata} description={course.description} headingLevel={headingLevel} />
      ) : <Link href={href} className="flex-1 rounded-xl p-5 focus-visible:outline-2 focus-visible:outline-offset-2">
        {coverPath && <Image src={coverPath} alt={course.title} width={300} height={200} className="mb-3 w-full rounded-lg object-cover" unoptimized />}
        <Heading className="text-lg font-bold">{course.title}</Heading>
        <p className="mt-1 text-sm font-semibold text-primary">
          {metadata}
        </p>
        {course.description && <p className="mt-2 line-clamp-3 text-sm leading-7 text-muted-foreground">{course.description}</p>}
      </Link>}
      {actions && <div className="border-t px-5 py-3">{actions}</div>}
    </div>
  );
}
