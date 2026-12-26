export const providers = { youtube: "YouTube", vimeo: "Vimeo" };
export type Source = keyof typeof providers | "upload";
export type Settings = {
  enabled: boolean;
  external: boolean;
  uploads: boolean;
  max_mb: number;
  max_seconds: number;
  formats: string[];
  providers: string[];
  retention_days: number | null;
};
export const states = {
  draft: "مسودة",
  submitted: "بانتظار المراجعة",
  under_review: "قيد المراجعة",
  published: "منشور",
  rejected: "مرفوض",
  changes_requested: "مطلوب تعديل",
  superseded: "نسخة سابقة",
  unpublished: "متوقف",
};
export type Version = {
  id: string;
  teacher: string;
  name: string;
  subject: string;
  source: Source;
  media: string;
  state: keyof typeof states;
  created: string;
  submitted: string | null;
  reviewed: string | null;
  reviewer: string | null;
  published: string | null;
  duration: number | null;
  bytes: number | null;
  verified: string | null;
  revision: string | null;
  limit_seconds: number;
  current_id: string | null;
  previous: string | null;
  reason: string | null;
  history: { at: string; event: keyof typeof states }[];
};
export function externalSource(raw: string) {
  if (raw.length > 512 || !/^https:\/\/[a-z.]+\//i.test(raw) || /[\\<>\s]/.test(raw)) return null;
  try {
    const u = new URL(raw);
    if (u.username || u.password || u.port || u.hash) return null;
    const host = u.hostname.replace(/^www\./, "");
    if (host === "vimeo.com" && /^\/[1-9]\d{4,11}$/.test(u.pathname) && !u.search)
      return { source: "vimeo" as const, media: u.pathname.slice(1) };
    const id =
      host === "youtu.be"
        ? u.pathname.slice(1)
        : ["youtube.com", "m.youtube.com"].includes(host)
          ? u.pathname === "/watch" && u.searchParams.getAll("v").length === 1
            ? u.searchParams.get("v")
            : u.pathname.match(/^\/(?:embed|shorts)\/([\w-]{11})$/)?.[1]
          : null;
    return id && /^[\w-]{11}$/.test(id) ? { source: "youtube" as const, media: id } : null;
  } catch {
    return null;
  }
}
export function embed(source: Source, media: string) {
  if (source === "youtube" && /^[\w-]{11}$/.test(media))
    return "https://www.youtube-nocookie.com/embed/" + media + "?rel=0";
  if (source === "vimeo" && /^[1-9]\d{4,11}$/.test(media))
    return "https://player.vimeo.com/video/" + media + "?dnt=1";
  return null;
}
export function sourceName(v: Version) {
  return v.source === "upload" ? "رفع مباشر · " + v.media.toUpperCase() : providers[v.source];
}
export function date(value: string | null) {
  return value ? new Date(value).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" }) : "—";
}
