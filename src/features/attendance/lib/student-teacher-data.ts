import { ownerClient } from "@/lib/supabase/server";
import { resolveDateRange, type AttendancePeriod, type DateRange } from "./admin-attendance-data";
import type { StudentAttendanceSummary, TeacherAttendanceSummary } from "./admin-attendance-data";

export interface StudentListFilters {
  search?: string;
  stageId?: string;
  gradeId?: string;
  groupId?: string;
  minRate?: number;
  maxRate?: number;
  repeatedAbsence?: boolean;
  period?: AttendancePeriod;
  customRange?: DateRange;
  page: number;
  pageSize: number;
}

export interface StudentListResult {
  students: StudentAttendanceSummary[];
  total: number;
  page: number;
  pageSize: number;
  error: boolean;
}

export async function loadStudentList(filters: StudentListFilters): Promise<StudentListResult> {
  const client = await ownerClient();
  if (!client) return { students: [], total: 0, page: filters.page, pageSize: filters.pageSize, error: true };

  const page = Math.max(1, filters.page);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize));
  const start = (page - 1) * pageSize;

  const { from, to } = filters.customRange ?? resolveDateRange(filters.period ?? "last30");

  let query = client
    .from("group_members")
    .select(
      `student_id, profiles(display_name), learning_groups(id, name, stage_id, grade_id, course_id),
      stages(name), grades(name)`
    )
    .eq("active", true);

  if (filters.stageId) query = query.eq("learning_groups.stage_id", filters.stageId);
  if (filters.gradeId) query = query.eq("learning_groups.grade_id", filters.gradeId);
  if (filters.groupId) query = query.eq("group_id", filters.groupId);
  if (filters.search) {
    query = query.ilike("profiles.display_name", `%${filters.search}%`);
  }

  const { data, error, count } = await query.range(start, start + pageSize);

  if (error) return { students: [], total: 0, page, pageSize, error: true };

  const rows = (data ?? []) as Array<any>;
  const studentIds = [...new Set(rows.map((r) => r.student_id))];

  const summaries: StudentAttendanceSummary[] = [];

  if (studentIds.length > 0) {
    const { data: att, error: attError } = await client
      .from("session_attendance")
      .select("session_id, student_id, status, marked_at")
      .in("student_id", studentIds)
      .gte("marked_at", `${from}T00:00:00Z`)
      .lte("marked_at", `${to}T23:59:59Z`);

    if (!attError) {
      const records = (att ?? []) as Array<{ session_id: string; student_id: string; status: string; marked_at: string }>;
      const studentStats = new Map<string, { present: number; absent: number; late: number; excused: number; total: number; lastMarked: string | null }>();
      for (const r of records) {
        const existing = studentStats.get(r.student_id) ?? { present: 0, absent: 0, late: 0, excused: 0, total: 0, lastMarked: null };
        existing.total += 1;
        if (r.status === "present") existing.present += 1;
        else if (r.status === "absent") existing.absent += 1;
        else if (r.status === "late") existing.late += 1;
        else if (r.status === "excused") existing.excused += 1;
        if (r.marked_at && (!existing.lastMarked || r.marked_at > existing.lastMarked)) {
          existing.lastMarked = r.marked_at;
        }
        studentStats.set(r.student_id, existing);
      }

      for (const row of rows) {
        const stats = studentStats.get(row.student_id) ?? { present: 0, absent: 0, late: 0, excused: 0, total: 0, lastMarked: null };
        const totalEligible = stats.total;
        const attendanceRate = totalEligible > 0 ? (stats.present / totalEligible) * 100 : 0;
        const repeatedAbsence = stats.absent >= 3;

        summaries.push({
          studentId: row.student_id,
          studentName: row.profiles?.display_name ?? "طالب",
          stageName: row.stages?.name ?? null,
          gradeName: row.grades?.name ?? null,
          groupName: row.learning_groups?.name ?? null,
          totalEligible,
          presentCount: stats.present,
          absentCount: stats.absent,
          lateCount: stats.late,
          excusedCount: stats.excused,
          unmarkedCount: 0,
          attendanceRate,
          lastAttendance: stats.lastMarked ?? null,
          repeatedAbsence,
        });
      }
    }
  }

  return { students: summaries, total: count ?? 0, page, pageSize, error: false };
}

// ==========================================
// Teachers list
// ==========================================

export interface TeacherListFilters {
  teacherId?: string;
  stageId?: string;
  gradeId?: string;
  subjectId?: string;
  groupId?: string;
  period?: AttendancePeriod;
  customRange?: DateRange;
  page: number;
  pageSize: number;
}

export interface TeacherListResult {
  teachers: TeacherAttendanceSummary[];
  total: number;
  page: number;
  pageSize: number;
  error: boolean;
}

export async function loadTeacherList(filters: TeacherListFilters): Promise<TeacherListResult> {
  const client = await ownerClient();
  if (!client) return { teachers: [], total: 0, page: filters.page, pageSize: filters.pageSize, error: true };

  const page = Math.max(1, filters.page);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize));
  const start = (page - 1) * pageSize;

  const { from, to } = filters.customRange ?? resolveDateRange(filters.period ?? "last30");

  let query = client
    .from("profiles")
    .select(
      `user_id, display_name, account_roles(role_code),
      teacher_profiles(full_name, specialization),
      learning_groups!inner(id, name, stage_id, grade_id, course_id, teacher_id),
      stages(name), grades(name), subjects(name)`
    )
    .eq("account_roles.role_code", "teacher")
    .eq("status", "active")
    .order("display_name");

  if (filters.stageId) query = query.eq("learning_groups.stage_id", filters.stageId);
  if (filters.gradeId) query = query.eq("learning_groups.grade_id", filters.gradeId);
  if (filters.groupId) query = query.eq("learning_groups.group_id", filters.groupId);

  const { data, error, count } = await query.range(start, start + pageSize);

  if (error) return { teachers: [], total: 0, page, pageSize, error: true };

  const rows = (data ?? []) as Array<any>;
  const teachers: TeacherAttendanceSummary[] = [];
  const now = new Date();

  const teacherMap = new Map<string, { name: string; subject: string | null; groups: Set<string> }>();
  for (const row of rows) {
    const tid = row.user_id;
    const existing = teacherMap.get(tid) ?? { name: row.teacher_profiles?.full_name ?? row.display_name ?? "مدرس", subject: row.subjects?.name ?? null, groups: new Set<string>() };
    if (row.learning_groups?.name) existing.groups.add(row.learning_groups.name);
    teacherMap.set(tid, existing);
  }

  for (const [teacherId, info] of teacherMap) {
    const { data: sessions, error: sessionsError } = await client
      .from("class_sessions")
      .select("id, starts_at, status")
      .eq("teacher_id", teacherId)
      .gte("starts_at", `${from}T00:00:00Z`)
      .lte("starts_at", `${to}T23:59:59Z`);

    if (sessionsError) continue;

    const sessionList = (sessions ?? []) as Array<{ id: string; starts_at: string; status: string }>;
    const sessionIds = sessionList.map((s) => s.id);

    let sessionsHeld = 0;
    let submittedRecords = 0;
    let lastSubmission: string | null = null;

    if (sessionIds.length > 0) {
      const { data: att, error: attError } = await client
        .from("session_attendance")
        .select("session_id, marked_at")
        .in("session_id", sessionIds);

      if (!attError) {
        const records = (att ?? []) as Array<{ session_id: string; marked_at: string | null }>;
        const submittedSessionIds = new Set<string>();
        for (const r of records) {
          submittedSessionIds.add(r.session_id);
          if (r.marked_at && (!lastSubmission || r.marked_at > lastSubmission)) {
            lastSubmission = r.marked_at;
          }
        }
        submittedRecords = submittedSessionIds.size;
      }
    }

    for (const s of sessionList) {
      const startsAt = new Date(s.starts_at);
      if (startsAt <= now || s.status === "completed") {
        sessionsHeld += 1;
      }
    }

    const pendingRecords = Math.max(0, sessionsHeld - submittedRecords);
    const complianceRate = sessionsHeld > 0 ? (submittedRecords / sessionsHeld) * 100 : 0;

    teachers.push({
      teacherId,
      teacherName: info.name,
      subjectName: info.subject,
      groupsCount: info.groups.size,
      sessionsHeld,
      submittedRecords,
      pendingRecords,
      complianceRate,
      lastSubmission,
    });
  }

  return { teachers, total: count ?? 0, page, pageSize, error: false };
}