import { attendanceMetrics, percentage } from "./attendance-metrics";
import { ownerClient } from "@/lib/supabase/server";
import { attendanceQueryBounds, cairoDay, resolveDateRange, shiftAttendanceDay, type AttendancePeriod } from "./attendance-period";
import { embeddedRelation } from "./embedded-relation";

export interface ReportRow {
  period: string;
  sessionsHeld: number;
  eligibleRecords: number;
  presentRecords: number;
  absentRecords: number;
  lateRecords: number;
  excusedRecords: number;
  attendanceRate: number | null;
}

export interface ReportData {
  rows: ReportRow[];
  sessionsMissingAttendance: number;
  trend: Array<{ date: string; rate: number | null }>;
  byStage: Array<{ stage: string; rate: number | null; students: number }>;
  byTeacher: Array<{ teacher: string; compliance: number; sessions: number }>;
  bySubject: Array<{ subject: string; absenceRate: number; records: number }>;
  regularVsRemedial: Array<{ type: string; rate: number | null | null; sessions: number }>;
  error: boolean;
}

export async function readReportPages<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const pageSize = 200;
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await query(offset, offset + pageSize - 1);
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export async function loadReports(
  period: AttendancePeriod,
  custom?: { from: string; to: string },
): Promise<ReportData> {
  const errorResult: ReportData = { rows: [], sessionsMissingAttendance: 0, trend: [], byStage: [], byTeacher: [], bySubject: [], regularVsRemedial: [], error: true };
  const client = ownerClient();
  if (!client) return errorResult;

  const { from, to } = resolveDateRange(period, custom);
  const { start, end } = attendanceQueryBounds(from, to);

  const sessionList = await readReportPages((from, to) => client
    .from("class_sessions")
    .select(
      `id, starts_at, teacher_id, remedial_class_id, teacher_profiles(full_name),
      learning_groups(courses(grades(stages(name)), subjects(name))),
      remedial_classes(grades(stages(name)), subjects(name))`
    )
    .gte("starts_at", start)
    .lt("starts_at", end)
    .eq("status", "completed")
    .order("starts_at", { ascending: true }).order("id").range(from, to));

  if (!sessionList) return errorResult;
  const sessionIds = sessionList.map((s) => s.id);

  const trendMap = new Map<string, { present: number; eligible: number }>();
  const stageMap = new Map<string, { present: number; eligible: number; students: Set<string> }>();
  const teacherMap = new Map<string, { submitted: number; held: number; name: string }>();
  const subjectMap = new Map<string, { absent: number; records: number; name: string }>();

  const weeks = new Map<string, { sessions: number; eligible: number; present: number; absent: number; late: number; excused: number }>();
  const cohorts = { regular: { eligible: 0, present: 0, sessions: 0 }, remedial: { eligible: 0, present: 0, sessions: 0 } };

  const sessionAttendance = new Map<string, Array<{ student_id: string; status: string }>>();
  const sessionRoster = new Map<string, Set<string>>();
  for (let offset = 0; offset < sessionIds.length; offset += 100) {
    const ids = sessionIds.slice(offset, offset + 100);
    const [records, rosterEntries] = await Promise.all([
      readReportPages((from, to) => client
      .from("session_attendance")
      .select("session_id, student_id, status")
      .in("session_id", ids).order("session_id").order("student_id").range(from, to)),
      readReportPages((from, to) => client
        .from("session_roster_entries")
        .select("session_id, student_id")
        .in("session_id", ids).order("session_id").order("student_id").range(from, to)),
    ]);
    if (!records || !rosterEntries) return errorResult;

    for (const record of records) {
      const marks = sessionAttendance.get(record.session_id) ?? [];
      marks.push(record);
      sessionAttendance.set(record.session_id, marks);
    }
    for (const entry of rosterEntries) {
      const students = sessionRoster.get(entry.session_id) ?? new Set();
      students.add(entry.student_id);
      sessionRoster.set(entry.session_id, students);
    }
  }

  let sessionsMissingAttendance = 0;
  for (const s of sessionList) {
    const sessionDate = new Date(s.starts_at);
    const cairoDateStr = cairoDay(sessionDate);
    const dayStats = trendMap.get(cairoDateStr) ?? { present: 0, eligible: 0 };

    const rosterSet = sessionRoster.get(s.id) ?? new Set();
    const atts = (sessionAttendance.get(s.id) ?? []).filter(({ student_id }) => rosterSet.has(student_id));

    let present = 0, absent = 0, late = 0, excused = 0;
    for (const a of atts) {
      if (a.status === "present") present += 1;
      else if (a.status === "absent") absent += 1;
      else if (a.status === "late") late += 1;
      else if (a.status === "excused") excused += 1;
    }

    const { attended, marked } = attendanceMetrics(present, late, absent, rosterSet.size);
    if (marked < rosterSet.size) sessionsMissingAttendance += 1;
    const weekday = new Date(cairoDateStr + "T00:00:00Z").getUTCDay();
    const weekKey = shiftAttendanceDay(cairoDateStr, -weekday);
    const week = weeks.get(weekKey) ?? { sessions: 0, eligible: 0, present: 0, absent: 0, late: 0, excused: 0 };
    week.sessions += 1;
    week.eligible += rosterSet.size;
    week.present += present;
    week.absent += absent;
    week.late += late;
    week.excused += excused;
    weeks.set(weekKey, week);

    const cohort = s.remedial_class_id ? cohorts.remedial : cohorts.regular;
    cohort.eligible += marked;
    cohort.present += attended;
    cohort.sessions += 1;

    dayStats.eligible += marked;
    dayStats.present += attended;
    trendMap.set(cairoDateStr, dayStats);

    const academicContext = s.remedial_class_id
      ? embeddedRelation(s.remedial_classes)
      : embeddedRelation(embeddedRelation(s.learning_groups)?.courses);
    const stageName = embeddedRelation(embeddedRelation(academicContext?.grades)?.stages)?.name ?? "غير محدد";
    const stageStats = stageMap.get(stageName) ?? { present: 0, eligible: 0, students: new Set<string>() };
    stageStats.present += attended;
    stageStats.eligible += marked;
    for (const sid of rosterSet) stageStats.students.add(sid);
    stageMap.set(stageName, stageStats);

    const teacherId = s.teacher_id;
    const teacherName = embeddedRelation(s.teacher_profiles)?.full_name ?? "مدرس";
    const teacherStats = teacherMap.get(teacherId) ?? { submitted: 0, held: 0, name: teacherName };
    if (marked > 0 && marked === rosterSet.size) teacherStats.submitted += 1;
    teacherStats.held += 1;
    teacherMap.set(teacherId, teacherStats);

    const subjectName = embeddedRelation(academicContext?.subjects)?.name ?? "غير محدد";
    const subjectStats = subjectMap.get(subjectName) ?? { absent: 0, records: 0, name: subjectName };
    subjectStats.absent += absent;
    subjectStats.records += marked;
    subjectMap.set(subjectName, subjectStats);
  }

  const rows: ReportRow[] = [];
  for (const [weekKey, w] of weeks) {
    const rate = attendanceMetrics(w.present, w.late, w.absent, w.eligible).attendanceRate;
    rows.push({
      period: weekKey,
      sessionsHeld: w.sessions,
      eligibleRecords: w.eligible,
      presentRecords: w.present,
      absentRecords: w.absent,
      lateRecords: w.late,
      excusedRecords: w.excused,
      attendanceRate: rate,
    });
  }
  rows.sort((a, b) => a.period.localeCompare(b.period));

  const trend = Array.from(trendMap.entries())
    .map(([date, stats]) => ({ date, rate: percentage(stats.present, stats.eligible) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const byStage = Array.from(stageMap.entries())
    .map(([stage, stats]) => ({ stage, rate: percentage(stats.present, stats.eligible), students: stats.students.size }))
    .sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));

  const byTeacher = Array.from(teacherMap.entries())
    .map(([, stats]) => ({ teacher: stats.name, compliance: stats.held > 0 ? (stats.submitted / stats.held) * 100 : 0, sessions: stats.held }))
    .sort((a, b) => b.compliance - a.compliance);

  const bySubject = Array.from(subjectMap.entries())
    .filter(([, stats]) => stats.records > 0)
    .map(([subject, stats]) => ({ subject, absenceRate: stats.records > 0 ? (stats.absent / stats.records) * 100 : 0, records: stats.records }))
    .sort((a, b) => b.absenceRate - a.absenceRate);

  const regularVsRemedial = [
    { type: "?????", ...cohorts.regular },
    { type: "?????", ...cohorts.remedial },
  ].map(({ type, present, eligible, sessions }) => ({
    type, rate: percentage(present, eligible), sessions,
  }));

  return {
    rows,
    sessionsMissingAttendance,
    trend,
    byStage,
    byTeacher,
    bySubject,
    regularVsRemedial,
    error: false,
  };
}
