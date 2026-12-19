import type { SupabaseClient } from "@supabase/supabase-js";
import type { MutationOutcome } from "../../shared/utils/mutation-result.ts";
import { activeLinkedStudentIds } from "./guardian-learner-scope.ts";

export type AttendanceRole = "student" | "parent";
export type AttendanceStatus = "present" | "absent" | "late";

type StudentAttendanceRecord = {
  session_id: string;
  student_id: string;
  status: string;
  class_sessions: { title: string; starts_at: string } | null;
  profiles: { display_name: string } | null;
};

export type AttendanceData =
  | { state: "unavailable" }
  | { state: "empty" }
  | { state: "error" }
  | { state: "ready"; records: StudentAttendanceRecord[] };

export function isAttendanceStatus(value: string): value is AttendanceStatus {
  return value === "present" || value === "absent" || value === "late";
}

export function isUuid(value: string) {
  return /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value);
}

export async function applyAttendanceRecord(
  client: SupabaseClient,
  sessionId: string,
  studentId: string,
  status: AttendanceStatus,
): Promise<MutationOutcome> {
  const { data, error } = await client.rpc("record_session_attendance", {
    p_session: sessionId,
    p_student: studentId,
    p_status: status,
  });
  if (error) return "failed";
  return data === true ? "saved" : "not_found";
}

export async function loadAttendanceData(client: SupabaseClient, {
  role,
  userId,
  sessionId,
  requestedLearner,
}: {
  role: AttendanceRole;
  userId: string;
  sessionId?: string;
  requestedLearner?: string | string[];
}): Promise<AttendanceData> {
  if (sessionId !== undefined && (typeof sessionId !== "string" || !isUuid(sessionId))) return { state: "error" };
  if (role !== "student" && role !== "parent") return { state: "error" };
  let studentIds = role === "student" ? [userId] : [];
  if (role === "parent") {
    const scope = await activeLinkedStudentIds(client, userId, requestedLearner);
    if (scope.error) return { state: "error" };
    if (requestedLearner !== undefined && !scope.ids.length) return { state: "unavailable" };
    studentIds = scope.ids;
  }
  if (!studentIds.length) return { state: "empty" };
  let attendance = client.from("session_attendance")
    .select("session_id,student_id,status,class_sessions(title,starts_at),profiles!session_attendance_student_id_fkey(display_name)")
    .in("student_id", studentIds);
  if (sessionId) attendance = attendance.eq("session_id", sessionId);
  const { data, error } = await attendance.order("marked_at", { ascending: false }).limit(50);
  if (error) return { state: "error" };
  const records = (data ?? []) as unknown as StudentAttendanceRecord[];
  return records.length ? { state: "ready", records } : { state: "empty" };
}
