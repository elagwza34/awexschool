import { attendanceMetrics } from "./attendance-metrics";
import { readReportPages } from "./reports-data";
import { embeddedRelation } from "./embedded-relation";
import { ownerClient } from "@/lib/supabase/server";
import { attendanceQueryBounds, resolveDateRange, type AttendancePeriod, type DateRange } from "./attendance-period";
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
      `student_id, group_id, profiles!inner(display_name,status), learning_groups!inner(id,name,active,courses!inner(grades!inner(id,name,stage_id,stages(name))))`,
      { count: "exact" }
    )
    .eq("learning_groups.active", true).eq("profiles.status", "active");

  if (filters.stageId) query = query.eq("learning_groups.courses.grades.stage_id", filters.stageId);
  if (filters.gradeId) query = query.eq("learning_groups.courses.grades.id", filters.gradeId);
  if (filters.groupId) query = query.eq("group_id", filters.groupId);
  if (filters.search) {
    query = query.ilike("profiles.display_name", `%${filters.search}%`);
  }

  const { data, error, count } = await query.order("student_id").order("group_id").range(start, start + pageSize - 1);

  if (error) return { students: [], total: 0, page, pageSize, error: true };

  const rows = data ?? [];
  const studentIds = [...new Set(rows.map((r) => r.student_id))];

  const summaries: StudentAttendanceSummary[] = [];

  if (studentIds.length > 0) {
    const failure = { students: [], total: 0, page, pageSize, error: true };
    const bounds = attendanceQueryBounds(from, to);
    const groups = [...new Set(rows.map((row) => row.group_id))];
    const sessions = await readReportPages((lo, hi) => client.from("class_sessions")
      .select("id, group_id").in("group_id", groups).eq("status", "completed")
      .gte("starts_at", bounds.start).lt("starts_at", bounds.end).order("id").range(lo, hi));
    if (!sessions) return failure;
    const groupBySession = new Map(sessions.map((session) => [session.id, session.group_id]));
    const empty = () => ({ present: 0, absent: 0, late: 0, excused: 0, total: 0, unmarked: 0, lastMarked: null as string | null });
    const studentStats = new Map<string, ReturnType<typeof empty>>();
    for (let offset = 0; offset < sessions.length; offset += 50) {
      const ids = sessions.slice(offset, offset + 50).map((session) => session.id);
      const [roster, marks] = await Promise.all([
        readReportPages((lo, hi) => client.from("session_roster_entries")
          .select("session_id, student_id").in("session_id", ids).in("student_id", studentIds)
          .order("session_id").order("student_id").range(lo, hi)),
        readReportPages((lo, hi) => client.from("session_attendance")
          .select("session_id, student_id, status, marked_at").in("session_id", ids).in("student_id", studentIds)
          .order("session_id").order("student_id").range(lo, hi)),
      ]);
      if (!roster || !marks) return failure;
      const byStudent = new Map(marks.map((mark) => [mark.session_id + ":" + mark.student_id, mark]));
      for (const entry of roster) {
        const key = groupBySession.get(entry.session_id) + ":" + entry.student_id;
        const stats = studentStats.get(key) ?? empty();
        stats.total++;
        const mark = byStudent.get(entry.session_id + ":" + entry.student_id);
        const status = mark?.status;
        if (status === "present" || status === "late" || status === "absent" || status === "excused") {
          stats[status as "present" | "late" | "absent" | "excused"]++;
        } else stats.unmarked++;
        if (mark?.marked_at && (!stats.lastMarked || mark.marked_at > stats.lastMarked)) stats.lastMarked = mark.marked_at;
        studentStats.set(key, stats);
      }
    }

    for (const row of rows) {
      const stats = studentStats.get(row.group_id + ":" + row.student_id) ?? empty();
      const totalEligible = stats.total;
      const { attendanceRate } = attendanceMetrics(stats.present, stats.late, stats.absent, totalEligible);
      const repeatedAbsence = stats.absent >= 3;

      summaries.push({
        groupId: row.group_id,
        studentId: row.student_id,
        studentName: embeddedRelation(row.profiles)?.display_name ?? "طالب",
        stageName: embeddedRelation(embeddedRelation(embeddedRelation(embeddedRelation(row.learning_groups)?.courses)?.grades)?.stages)?.name ?? null,
        gradeName: embeddedRelation(embeddedRelation(embeddedRelation(row.learning_groups)?.courses)?.grades)?.name ?? null,
        groupName: embeddedRelation(row.learning_groups)?.name ?? null,
        totalEligible,
        presentCount: stats.present,
        absentCount: stats.absent,
        lateCount: stats.late,
        excusedCount: stats.excused,
        unmarkedCount: stats.unmarked,
        attendanceRate,
        lastAttendance: stats.lastMarked ?? null,
        repeatedAbsence,
      });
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
      `user_id, display_name, account_roles!inner(role_code),
      teacher_profiles!inner(full_name, subjects(name), learning_groups(id,name,courses!inner(grades!inner(id,stage_id))))`,
      { count: "exact" }
    )
    .eq("account_roles.role_code", "teacher")
    .eq("status", "active")
    .order("display_name").order("user_id");

  if (filters.stageId) query = query.eq("teacher_profiles.learning_groups.stage_id", filters.stageId);
  if (filters.gradeId) query = query.eq("teacher_profiles.learning_groups.grade_id", filters.gradeId);
  if (filters.groupId) query = query.eq("teacher_profiles.learning_groups.id", filters.groupId);

  const { data, error, count } = await query.range(start, start + pageSize - 1);

  if (error) return { teachers: [], total: 0, page, pageSize, error: true };

  const rows = data ?? [];
  const teachers: TeacherAttendanceSummary[] = [];


  const teacherMap = new Map<string, { name: string; subject: string | null; groups: Set<string> }>();
  for (const row of rows) {
    const tid = row.user_id;
    const existing = teacherMap.get(tid) ?? { name: embeddedRelation(row.teacher_profiles)?.full_name ?? row.display_name ?? "مدرس", subject: embeddedRelation(embeddedRelation(row.teacher_profiles)?.subjects)?.name ?? null, groups: new Set<string>() };
    for (const group of embeddedRelation(row.teacher_profiles)?.learning_groups ?? []) existing.groups.add(group.name);
    teacherMap.set(tid, existing);
  }

  if (!teacherMap.size) return { teachers, total: count ?? 0, page, pageSize, error: false };
  const failure = { teachers: [], total: 0, page, pageSize, error: true };
  const bounds = attendanceQueryBounds(from, to);
  const sessions = await readReportPages((lo, hi) => client.from("class_sessions")
    .select("id, teacher_id").in("teacher_id", [...teacherMap.keys()]).eq("status", "completed")
    .gte("starts_at", bounds.start).lt("starts_at", bounds.end).order("id").range(lo, hi));
  if (!sessions) return failure;
  const latest = new Map<string, string>();
  for (let offset = 0; offset < sessions.length; offset += 50) {
    const ids = sessions.slice(offset, offset + 50).map((session) => session.id);
    const marks = await readReportPages((lo, hi) => client.from("session_attendance")
      .select("session_id, marked_at").in("session_id", ids)
      .order("session_id").order("student_id").range(lo, hi));
    if (!marks) return failure;
    for (const mark of marks) {
      const previous = latest.get(mark.session_id) ?? "";
      if (mark.marked_at > previous) latest.set(mark.session_id, mark.marked_at);
    }
  }

  for (const [teacherId, info] of teacherMap) {
    const held = sessions.filter(session => session.teacher_id === teacherId);
    const sessionsHeld = held.length;
    const submissions = held.flatMap(session => latest.get(session.id) ?? []).sort();
    const submittedRecords = submissions.length;
    const lastSubmission = submissions.at(-1) ?? null;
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
