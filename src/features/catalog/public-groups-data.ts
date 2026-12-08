import type { SupabaseClient } from "@supabase/supabase-js";
import { configurationFailure, dataFailure, dataReady } from "../../shared/utils/data-result.ts";
import type { CourseTrack } from "./types";

export type PublicGroupFilters = Partial<Record<"stage" | "grade" | "subject" | "track" | "day", string>>;
export const publicGroupWeekdays = ["الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"];

type PublicGroup = {
  id: string;
  name: string;
  weekday: number;
  starts_at_local: string;
  timezone: string;
  course_id: string;
  courses: {
    track: CourseTrack;
    grades: { name: string; stage_id: string; stages: { name: string } | null };
    subjects: { name: string } | null;
  };
};

export async function loadPublicGroups(client: SupabaseClient | null, filters: PublicGroupFilters = {}) {
  if (!client) return configurationFailure();
  let query = client.from("learning_groups")
    .select("id,name,weekday,starts_at_local,timezone,course_id,courses!inner(track,grades!inner(name,stage_id,stages(name)),subjects(name))")
    .eq("active", true).eq("courses.status", "published").order("name");
  if (filters.stage) query = query.eq("courses.grades.stage_id", filters.stage);
  if (filters.grade) query = query.eq("courses.grade_id", filters.grade);
  if (filters.subject) query = query.eq("courses.subject_id", filters.subject);
  if (filters.track === "arabic" || filters.track === "languages") query = query.eq("courses.track", filters.track);
  if (filters.day && /^[1-7]$/.test(filters.day)) query = query.eq("weekday", Number(filters.day));
  const { data, error } = await query.overrideTypes<PublicGroup[], { merge: false }>();
  return error ? dataFailure(error) : dataReady(data ?? []);
}
