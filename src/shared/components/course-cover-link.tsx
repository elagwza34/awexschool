import Image from "next/image";
import Link from "next/link";

export function CourseCoverLink({ href, coverUrl, title, metadata, description, headingLevel = 3 }: {
  href: string;
  coverUrl: string;
  title: string;
  metadata?: string;
  description?: string | null;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";

  return (
    <Link
      href={href}
      className="group relative isolate flex aspect-[2480/3508] w-full shrink-0 flex-col justify-end overflow-hidden bg-emerald-950 p-5 text-white focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
    >
      <Image src={coverUrl} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="-z-20 object-cover" unoptimized />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-emerald-950 via-emerald-950/80 to-emerald-950/35" />
      <Heading className="text-lg font-bold">{title}</Heading>
      {metadata && <p className="mt-1 text-sm font-semibold text-emerald-100">{metadata}</p>}
      {description && (
        <div className="grid grid-rows-[1fr] motion-safe:transition-[grid-template-rows] motion-safe:duration-200 [@media(hover:hover)]:grid-rows-[0fr] group-hover:grid-rows-[1fr] group-focus-within:grid-rows-[1fr]">
          <div className="min-h-0 overflow-hidden">
            <p className="mt-2 line-clamp-3 text-sm leading-6">{description}</p>
          </div>
        </div>
      )}
    </Link>
  );
}
