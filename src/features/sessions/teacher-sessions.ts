import type { SupabaseClient } from "@supabase/supabase-js";
import { cairoSessionInput, parseCairoSessionStart } from "./session-time.ts";

type Relation = { name: string } | { name: string }[] | null;
type Session = {
  id: string; title: string; starts_at: string; ends_at: string;
  status: "scheduled" | "cancelled" | "completed";
  teacher_id: string; remedial_class_id: string | null;
  learning_groups: Relation; remedial_classes: Relation;
};

export function teacherDate(value: unknown, today: string) {
  return typeof value === "string" && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
    value > "1000-01-01" && value < "9999-12-23" && parseCairoSessionStart(value + "T12:00") ? value : today;
}

export function teacherSessionPage(value: unknown) {
  return typeof value === "string" && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
}

// At the spring transition Cairo skips midnight and starts the day at 01:00.
function dayStart(date: string) {
  return parseCairoSessionStart(date + "T00:00") ?? parseCairoSessionStart(date + "T01:00");
}

function relationName(value: Relation) {
  return (Array.isArray(value) ? value[0] : value)?.name;
}

export function lessonForTeacher(row: Session, teacher: { id: string; name: string }, now: Date) {
  if (row.teacher_id !== teacher.id) return null;
  const local = cairoSessionInput(new Date(row.starts_at));
  const groupName = row.remedial_class_id
    ? "تقوية · " + (relationName(row.remedial_classes) || "فصل تقوية")
    : relationName(row.learning_groups) || "مجموعة تعليمية";
  return {
    id: row.id, title: row.title, teacherName: teacher.name, teacherId: teacher.id,
    groupName, courseId: groupName, date: local.slice(0, 10), time: local.slice(11, 16),
    duration: Math.max(1, Math.round((Date.parse(row.ends_at) - Date.parse(row.starts_at)) / 60000)),
    elapsed: Date.parse(row.ends_at) <= now.getTime(),
    status: row.status, source: "session-preview" as const,
    joinPath: row.status === "scheduled" && Date.parse(row.starts_at) <= now.getTime() && Date.parse(row.ends_at) > now.getTime()
      ? "/teacher/session-meeting?session=" + encodeURIComponent(row.id) : undefined,
  };
}

export async function teacherSessions(client: SupabaseClient, teacher: { id: string; name: string },
  window: { start: string; end: string } | { page: number; filter?: string; day?: string; group?: string; remedial?: string }, now: Date) {
  const query = client.from("class_sessions")
    .select("id,title,teacher_id,starts_at,ends_at,status,remedial_class_id,learning_groups(name),remedial_classes(name)")
    .eq("teacher_id", teacher.id).order("starts_at").order("id");
  const size = 25;
  if ("page" in window) {
    const start = (window.page - 1) * size;
    if (window.group) query.eq("group_id", window.group);
    if (window.remedial) query.eq("remedial_class_id", window.remedial);
    if (window.filter === "completed" || window.filter === "cancelled") query.eq("status", window.filter);
    else if (window.filter === "today" && window.day) {
      const next = new Date(window.day + "T12:00:00Z");
      next.setUTCDate(next.getUTCDate() + 1);
      const from = dayStart(window.day);
      const to = dayStart(next.toISOString().slice(0,10));
      if (!from || !to) return null;
      query.gte("starts_at", from).lt("starts_at", to);
    } else if (window.filter !== "all") {
      query.eq("status", "scheduled").gt("ends_at", now.toISOString());
      if (window.filter === "current") query.lte("starts_at", now.toISOString());
    }
    query.range(start, start + size);
  } else {
    const start = dayStart(window.start);
    const end = dayStart(window.end);
    if (!start || !end) throw new Error("Invalid Cairo week");
    query.gte("starts_at", start).lt("starts_at", end);
  }
  const { data, error } = await query.overrideTypes<Session[], { merge: false }>();
  if (error || !data) return null;
  const rows = "page" in window ? data.slice(0, size) : data;
  const lessons = rows.flatMap(row => {
    const lesson = lessonForTeacher(row, teacher, now);
    return lesson ? [lesson] : [];
  });
  return { lessons, more: "page" in window && data.length > size };
}
