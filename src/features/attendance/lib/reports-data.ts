import { ownerClient } from "@/lib/supabase/server";
import { resolveDateRange, type AttendancePeriod } from "./admin-attendance-data";

export interface ReportRow {
  period: string;
  sessionsHeld: number;
  eligibleRecords: number;
  presentRecords: number;
  absentRecords: number;
  lateRecords: number;
  excusedRecords: number;
  attendanceRate: number;
}

export interface ReportData {
  rows: ReportRow[];
  trend: Array<{ date: string; rate: number }>;
  byStage: Array<{ stage: string; rate: number; students: number }>;
  byTeacher: Array<{ teacher: string; compliance: number; sessions: number }>;
  bySubject: Array<{ subject: string; absenceRate: number; records: number }>;
  regularVsRemedial: Array<{ type: string; rate: number; sessions: number }>;
  error: boolean;
}

export async function loadReports(
  period: AttendancePeriod,
  custom?: { from: string; to: string },
): Promise<ReportData> {
  const client = await ownerClient();
  if (!client) return { rows: [], trend: [], byStage: [], byTeacher: [], bySubject: [], regularVsRemedial: [], error: true };

  const { from, to } = resolveDateRange(period, custom);

  const { data: sessions, error: sessionsError } = await client
    .from("class_sessions")
    .select(
      `id, title, status, starts_at, group_id, teacher_id,
      learning_groups(name, teacher_profiles(full_name)),
      stages(name), grades(name), courses(title, subjects(name))`
    )
    .gte("starts_at", `${from}T00:00:00Z`)
    .lte("starts_at", `${to}T23:59:59Z`)
    .order("starts_at", { ascending: true });

  if (sessionsError) return { rows: [], trend: [], byStage: [], byTeacher: [], bySubject: [], regularVsRemedial: [], error: true };

  const sessionList = (sessions ?? []) as Array<any>;
  const sessionIds = sessionList.map((s) => s.id);

  const trendMap = new Map<string, { present: number; eligible: number }>();
  const stageMap = new Map<string, { present: number; eligible: number; students: Set<string> }>();
  const teacherMap = new Map<string, { submitted: number; held: number; name: string }>();
  const subjectMap = new Map<string, { absent: number; records: number; name: string }>();

  if (sessionIds.length > 0) {
    const { data: att, error: attError } = await client
      .from("session_attendance")
      .select("session_id, student_id, status, marked_at")
      .in("session_id", sessionIds);

    if (!attError) {
      const records = (att ?? []) as Array<{ session_id: string; student_id: string; status: string; marked_at: string }>;

      const { data: roster, error: rosterError } = await client
        .from("session_roster_entries")
        .select("session_id, student_id")
        .in("session_id", sessionIds);

      const rosterEntries = (roster ?? []) as Array<{ session_id: string; student_id: string }>;

      const sessionAttendance = new Map<string, Array<{ student_id: string; status: string; marked_at: string }>>();
      for (const r of records) {
        const arr = sessionAttendance.get(r.session_id) ?? [];
        arr.push(r);
        sessionAttendance.set(r.session_id, arr);
      }

      const sessionRoster = new Map<string, Set<string>>();
      for (const e of rosterEntries) {
        const set = sessionRoster.get(e.session_id) ?? new Set();
        set.add(e.student_id);
        sessionRoster.set(e.session_id, set);
      }

      for (const s of sessionList) {
        const sessionDate = new Date(s.starts_at);
        const cairoDateStr = sessionDate.toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" });
        const dayStats = trendMap.get(cairoDateStr) ?? { present: 0, eligible: 0 };

        const rosterSet = sessionRoster.get(s.id) ?? new Set();
        const atts = sessionAttendance.get(s.id) ?? [];

        let present = 0, absent = 0, late = 0, excused = 0;
        for (const a of atts) {
          if (a.status === "present") present += 1;
          else if (a.status === "absent") absent += 1;
          else if (a.status === "late") late += 1;
          else if (a.status === "excused") excused += 1;
        }

        dayStats.eligible += rosterSet.size;
        dayStats.present += present;
        trendMap.set(cairoDateStr, dayStats);

        const stageName = s.stages?.name ?? "غير محدد";
        const stageStats = stageMap.get(stageName) ?? { present: 0, eligible: 0, students: new Set<string>() };
        stageStats.present += present;
        stageStats.eligible += rosterSet.size;
        for (const sid of rosterSet) stageStats.students.add(sid);
        stageMap.set(stageName, stageStats);

        const teacherId = s.teacher_id;
        const teacherName = s.learning_groups?.teacher_profiles?.full_name ?? "مدرس";
        const teacherStats = teacherMap.get(teacherId) ?? { submitted: 0, held: 0, name: teacherName };
        if (atts.length > 0) teacherStats.submitted += 1;
        const startsAt = new Date(s.starts_at);
        if (startsAt <= new Date() || s.status === "completed") teacherStats.held += 1;
        teacherMap.set(teacherId, teacherStats);

        const subjectName = s.courses?.subjects?.name ?? "غير محدد";
        const subjectStats = subjectMap.get(subjectName) ?? { absent: 0, records: 0, name: subjectName };
        subjectStats.absent += absent;
        subjectStats.records += atts.length;
        subjectMap.set(subjectName, subjectStats);
      }
    }
  }

  const rows: ReportRow[] = [];
  const weekMap = new Map<string, { sessions: number; eligible: number; present: number; absent: number; late: number; excused: number }>();
  for (const s of sessionList) {
    const date = new Date(s.starts_at);
    const weekStart = new Date(date);
    weekStart.setDate(date.getDate() - date.getDay());
    const weekKey = weekStart.toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo" });
    const week = weekMap.get(weekKey) ?? { sessions: 0, eligible: 0, present: 0, absent: 0, late: 0, excused: 0 };
    week.sessions += 1;
    weekMap.set(weekKey, week);
  }

  for (const [weekKey, w] of weekMap) {
    const rate = w.eligible > 0 ? (w.present / w.eligible) * 100 : 0;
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
    .map(([date, stats]) => ({ date, rate: stats.eligible > 0 ? (stats.present / stats.eligible) * 100 : 0 }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const byStage = Array.from(stageMap.entries())
    .map(([stage, stats]) => ({ stage, rate: stats.eligible > 0 ? (stats.present / stats.eligible) * 100 : 0, students: stats.students.size }))
    .sort((a, b) => b.rate - a.rate);

  const byTeacher = Array.from(teacherMap.entries())
    .map(([tid, stats]) => ({ teacher: stats.name, compliance: stats.held > 0 ? (stats.submitted / stats.held) * 100 : 0, sessions: stats.held }))
    .sort((a, b) => b.compliance - a.compliance);

  const bySubject = Array.from(subjectMap.entries())
    .map(([subject, stats]) => ({ subject, absenceRate: stats.records > 0 ? (stats.absent / stats.records) * 100 : 0, records: stats.records }))
    .sort((a, b) => b.absenceRate - a.absenceRate);

  const regularVsRemedial = [
    { type: "منتظم", rate: 0, sessions: 0 },
    { type: "تقوية", rate: 0, sessions: 0 },
  ];

  return {
    rows,
    trend,
    byStage,
    byTeacher,
    bySubject,
    regularVsRemedial,
    error: false,
  };
}