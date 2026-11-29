import type { CourseTrack } from "./types";

export type CatalogSearchParams = Record<string, string | string[] | undefined>;

const singleValue = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : "";

// Browser query parameters can repeat. Bound and normalize them before rendering.
export function parseCatalogQuery(params: CatalogSearchParams) {
  const track = singleValue(params.track);
  const courseTrack: CourseTrack | undefined =
    track === "arabic" || track === "languages" ? track : undefined;
  return {
    q: singleValue(params.q).slice(0, 120),
    grade: singleValue(params.grade).slice(0, 80),
    subject: singleValue(params.subject).slice(0, 80),
    track: courseTrack,
  };
}
