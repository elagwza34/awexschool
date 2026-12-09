import { ownerClient, sessionClient, getAccount } from "@/lib/supabase/server";

const cairoDate = new Intl.DateTimeFormat("ar-EG", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export type AttendanceStatus = "present" | "absent" | "late" | "excused" | "unmarked";

const attendanceLabels: Record<string, string> = {
  present: "حاضر",
  absent: "غائب",
  late: "متأخر",
  excused: "معذر",
  unmarked: "غير مسجل",
};

export function attendanceLabel(status?: string): string {
  return attendanceLabels[status ?? ""] ?? "غير مسجل";
}

export type AttendanceRole = "admin" | "owner" | "teacher" | "student" | "parent" | "support" | "customer_service";

export type AdminCapability =
  | "attendance.view"
  | "attendance.view_all"
  | "attendance.record"
  | "attendance.submit"
  | "attendance.correct"
  | "attendance.reopen"
  | "attendance.export"
  | "attendance.manage_settings";

export type AttendancePeriod = "today" | "last7" | "last30" | "custom";

export interface DateRange {
  from: string;
  to: string;
}

export function resolveDateRange(period: AttendancePeriod, custom?: { from: string; to: string }): DateRange {
  const now = new Date();
  const cairoNow = new Date(now.toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const to = cairoDate.format(cairoNow);

  let from: string;
  switch (period) {
    case "today":
      from = to;
      break;
    case "last7":
      from = cairoDate.format(new Date(cairoNow.getTime() - 6 * 86400_000));
      break;
    case "last30":
      from = cairoDate.format(new Date(cairoNow.getTime() - 29 * 86400_000));
      break;
    case "custom":
      from = custom?.from ?? to;
      break;
  }
  return { from, to };
}

export type AccountWithRoles = {
  user: { id: string; email: string };
  name: string;
  roles: string[];
};

async function getAccountWithRoles(): Promise<AccountWithRoles | null> {
  const account = await getAccount();
  if (!account) return null;
  return {
    user: { id: account.user.id, email: account.user.email ?? "" },
    name: account.name,
    roles: account.roles,
  };
}

function hasRole(roles: string[], role: string): boolean {
  return roles.includes(role);
}

export async function userCapabilities(): Promise<Set<AdminCapability>> {
  const account = await getAccountWithRoles();
  if (!account) return new Set();
  const roles = account.roles;
  const caps = new Set<AdminCapability>();

  const isAdminOrOwner = hasRole(roles, "admin") || hasRole(roles, "owner");

  if (isAdminOrOwner) {
    caps.add("attendance.view");
    caps.add("attendance.view_all");
    caps.add("attendance.record");
    caps.add("attendance.submit");
    caps.add("attendance.correct");
    caps.add("attendance.reopen");
    caps.add("attendance.export");
    caps.add("attendance.manage_settings");
    return caps;
  }

  if (hasRole(roles, "teacher")) {
    caps.add("attendance.view");
    caps.add("attendance.record");
    caps.add("attendance.submit");
  }

  if (hasRole(roles, "support") || hasRole(roles, "customer_service")) {
    caps.add("attendance.view");
  }

  return caps;
}

export async function requireCapability(capability: AdminCapability): Promise<AccountWithRoles | null> {
  const account = await getAccountWithRoles();
  if (!account) return null;
  const caps = await userCapabilities();
  if (!caps.has(capability)) return null;
  return account;
}

// ==========================================
// KPIs
// ==========================================

export interface AttendanceKPIs {
  attendanceRate: number;
  absenceRate: number;
  sessionsHeld: number;
  sessionsMissingAttendance: number;
  eligibleRecords: number;
  presentRecords: number;
  absentRecords: number;
  lateRecords: number;
  excusedRecords: number;
  unmarkedRecords: number;
}

export interface SessionSummary {
  id: string;
  title: string;
  groupName: string | null;
  courseTitle: string | null;
  teacherName: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  eligibleCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  unmarkedCount: number;
  submitted: boolean;
  submittedBy: string | null;
  submittedAt: string | null;
  attendanceStatus: "not_started" | "awaiting" | "in_progress" | "completed" | "needs_review" | "closed";
}

export interface StudentAttendanceSummary {
  studentId: string;
  studentName: string;
  stageName: string | null;
  gradeName: string | null;
  groupName: string | null;
  totalEligible: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  unmarkedCount: number;
  attendanceRate: number;
  lastAttendance: string | null;
  repeatedAbsence: boolean;
}

export interface TeacherAttendanceSummary {
  teacherId: string;
  teacherName: string;
  subjectName: string | null;
  groupsCount: number;
  sessionsHeld: number;
  submittedRecords: number;
  pendingRecords: number;
  complianceRate: number;
  lastSubmission: string | null;
}

export async function loadAttendanceKPIs(
  period: AttendancePeriod,
  custom?: { from: string; to: string },
): Promise<{ kpis: AttendanceKPIs; error: boolean }> {
  const client = await ownerClient();
  if (!client) return { kpis: emptyKPIs(), error: true };

  const { from, to } = resolveDateRange(period, custom);

  const { data: sessions, error: sessionsError } = await client
    .from("class_sessions")
    .select("id, title, status, starts_at, ends_at, group_id, teacher_id")
    .gte("starts_at", `${from}T00:00:00Z`)
    .lte("starts_at", `${to}T23:59:59Z`)
    .order("starts_at", { ascending: false });

  if (sessionsError) return { kpis: emptyKPIs(), error: true };

  const sessionList = (sessions ?? []) as Array<{
    id: string;
    title: string;
    status: string;
    starts_at: string;
    ends_at: string;
    group_id: string | null;
    teacher_id: string | null;
  }>;

  const sessionIds = sessionList.map((s) => s.id);

  let eligibleRecords = 0;
  let presentRecords = 0;
  let absentRecords = 0;
  let lateRecords = 0;
  let excusedRecords = 0;
  let unmarkedRecords = 0;
  let sessionsMissingAttendance = 0;
  let sessionsHeld = 0;

  if (sessionIds.length > 0) {
    const { data: attendance, error: attendanceError } = await client
      .from("session_attendance")
      .select("session_id, student_id, status")
      .in("session_id", sessionIds);

    if (!attendanceError) {
      const records = (attendance ?? []) as Array<{ session_id: string; student_id: string; status: string }>;
      const sessionRecordCounts = new Map<string, { present: number; absent: number; late: number; excused: number; total: number }>();

      for (const r of records) {
        const counts = sessionRecordCounts.get(r.session_id) ?? { present: 0, absent: 0, late: 0, excused: 0, total: 0 };
        counts.total += 1;
        if (r.status === "present") counts.present += 1;
        else if (r.status === "absent") counts.absent += 1;
        else if (r.status === "late") counts.late += 1;
        else if (r.status === "excused") counts.excused += 1;
        sessionRecordCounts.set(r.session_id, counts);
      }

      const { data: rosterEntries, error: rosterError } = await client
        .from("session_roster_entries")
        .select("session_id, student_id")
        .in("session_id", sessionIds);

      if (!rosterError) {
        const entries = (rosterEntries ?? []) as Array<{ session_id: string; student_id: string }>;
        eligibleRecords = entries.length;

        for (const entry of entries) {
          const counts = sessionRecordCounts.get(entry.session_id);
          const record = records.find((r) => r.session_id === entry.session_id && r.student_id === entry.student_id);
          if (record) {
            if (record.status === "present") presentRecords += 1;
            else if (record.status === "absent") absentRecords += 1;
            else if (record.status === "late") lateRecords += 1;
            else if (record.status === "excused") excusedRecords += 1;
          } else {
            unmarkedRecords += 1;
          }
        }
      }

      for (const s of sessionList) {
        const counts = sessionRecordCounts.get(s.id);
        const hasRecords = counts ? counts.total > 0 : false;
        const startsAt = new Date(s.starts_at);
        const now = new Date();
        const isHeld = startsAt <= now || s.status === "completed" || s.status === "scheduled";

        if (isHeld) {
          sessionsHeld += 1;
          if (!hasRecords) {
            sessionsMissingAttendance += 1;
          }
        }
      }
    }
  }

  const attendanceRate = eligibleRecords > 0 ? (presentRecords / eligibleRecords) * 100 : 0;
  const absenceRate = eligibleRecords > 0 ? (absentRecords / eligibleRecords) * 100 : 0;

  return {
    kpis: {
      attendanceRate,
      absenceRate,
      sessionsHeld,
      sessionsMissingAttendance,
      eligibleRecords,
      presentRecords,
      absentRecords,
      lateRecords,
      excusedRecords,
      unmarkedRecords,
    },
    error: false,
  };
}

function emptyKPIs(): AttendanceKPIs {
  return {
    attendanceRate: 0,
    absenceRate: 0,
    sessionsHeld: 0,
    sessionsMissingAttendance: 0,
    eligibleRecords: 0,
    presentRecords: 0,
    absentRecords: 0,
    lateRecords: 0,
    excusedRecords: 0,
    unmarkedRecords: 0,
  };
}

// ==========================================
// Sessions list (server-side)
// ==========================================

export interface SessionListFilters {
  date?: string;
  groupId?: string;
  teacherId?: string;
  sessionStatus?: string;
  search?: string;
  period?: AttendancePeriod;
  customRange?: DateRange;
  page: number;
  pageSize: number;
}

export interface SessionListResult {
  sessions: SessionSummary[];
  total: number;
  page: number;
  pageSize: number;
  error: boolean;
}

export async function loadSessionList(filters: SessionListFilters): Promise<SessionListResult> {
  const client = await ownerClient();
  if (!client) return { sessions: [], total: 0, page: filters.page, pageSize: filters.pageSize, error: true };

  const page = Math.max(1, filters.page);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize));
  const start = (page - 1) * pageSize;

  const { from, to } = filters.customRange ?? resolveDateRange(filters.period ?? "last30");

  let query = client
    .from("class_sessions")
    .select(
      `id, title, status, starts_at, ends_at, group_id, teacher_id,
      learning_groups(id, name, teacher_profiles(full_name)),
      courses(id, title, subjects(id, name))`
    )
    .gte("starts_at", `${from}T00:00:00Z`)
    .lte("starts_at", `${to}T23:59:59Z`)
    .order("starts_at", { ascending: false });

  if (filters.date) {
    query = query.gte("starts_at", `${filters.date}T00:00:00Z`).lte("starts_at", `${filters.date}T23:59:59Z`);
  }
  if (filters.groupId) query = query.eq("group_id", filters.groupId);
  if (filters.teacherId) query = query.eq("teacher_id", filters.teacherId);
  if (filters.sessionStatus) query = query.eq("status", filters.sessionStatus);
  if (filters.search) {
    query = query.ilike("title", `%${filters.search}%`);
  }

  const { data, error, count } = await query.range(start, start + pageSize);

  if (error) return { sessions: [], total: 0, page, pageSize, error: true };

  const rows = (data ?? []) as Array<any>;
  const sessionIds = rows.map((r) => r.id);

  let attendanceMap = new Map<string, { present: number; absent: number; late: number; excused: number; total: number; submitted: boolean; submittedBy: string | null; submittedAt: string | null; eligible: number }>();

  if (sessionIds.length > 0) {
    const { data: att, error: attError } = await client
      .from("session_attendance")
      .select("session_id, student_id, status, marked_by, marked_at")
      .in("session_id", sessionIds);

    if (!attError) {
      const records = (att ?? []) as Array<{ session_id: string; student_id: string; status: string; marked_by: string | null; marked_at: string | null }>;
      for (const r of records) {
        const existing = attendanceMap.get(r.session_id) ?? { present: 0, absent: 0, late: 0, excused: 0, total: 0, submitted: false, submittedBy: null, submittedAt: null, eligible: 0 };
        existing.total += 1;
        if (r.status === "present") existing.present += 1;
        else if (r.status === "absent") existing.absent += 1;
        else if (r.status === "late") existing.late += 1;
        else if (r.status === "excused") existing.excused += 1;
        if (r.marked_at) {
          existing.submitted = true;
          existing.submittedBy = r.marked_by;
          existing.submittedAt = r.marked_at;
        }
        attendanceMap.set(r.session_id, existing);
      }
    }

    const { data: roster, error: rosterError } = await client
      .from("session_roster_entries")
      .select("session_id, student_id")
      .in("session_id", sessionIds);

    if (!rosterError) {
      const entries = (roster ?? []) as Array<{ session_id: string; student_id: string }>;
      const rosterCounts = new Map<string, number>();
      for (const e of entries) {
        rosterCounts.set(e.session_id, (rosterCounts.get(e.session_id) ?? 0) + 1);
      }
      for (const [sid, count] of rosterCounts) {
        const existing = attendanceMap.get(sid) ?? { present: 0, absent: 0, late: 0, excused: 0, total: 0, submitted: false, submittedBy: null, submittedAt: null, eligible: 0 };
        attendanceMap.set(sid, { ...existing, eligible: count });
      }
    }
  }

  const sessions: SessionSummary[] = [];
  const now = new Date();

  for (const r of rows) {
    const stats = attendanceMap.get(r.id) ?? { present: 0, absent: 0, late: 0, excused: 0, total: 0, submitted: false, submittedBy: null, submittedAt: null, eligible: 0 };
    const eligible = stats.eligible ?? 0;

    let attendanceStatus: SessionSummary["attendanceStatus"];
    const startsAt = new Date(r.starts_at);
    if (startsAt > now) {
      attendanceStatus = "not_started";
    } else if (!stats.submitted) {
      attendanceStatus = "awaiting";
    } else if (stats.total === 0) {
      attendanceStatus = "awaiting";
    } else {
      attendanceStatus = "completed";
    }

    sessions.push({
      id: r.id,
      title: r.title,
      groupName: r.learning_groups?.name ?? null,
      courseTitle: r.courses?.title ?? null,
      teacherName: r.learning_groups?.teacher_profiles?.full_name ?? null,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      status: r.status,
      eligibleCount: eligible,
      presentCount: stats.present,
      absentCount: stats.absent,
      lateCount: stats.late,
      excusedCount: stats.excused,
      unmarkedCount: eligible - stats.total,
      submitted: stats.submitted,
      submittedBy: stats.submittedBy,
      submittedAt: stats.submittedAt,
      attendanceStatus,
    });
  }

  return { sessions, total: count ?? 0, page, pageSize, error: false };
}

// ==========================================
// Session detail
// ==========================================

export interface SessionDetail {
  id: string;
  title: string;
  groupName: string | null;
  courseTitle: string | null;
  subjectName: string | null;
  stageName: string | null;
  gradeName: string | null;
  teacherId: string | null;
  teacherName: string | null;
  startsAt: string;
  endsAt: string;
  status: string;
  meetingProvider: string | null;
  meetingLink: string | null;
  eligibleCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  unmarkedCount: number;
  submitted: boolean;
  submittedBy: string | null;
  submittedAt: string | null;
}

export interface StudentAttendanceRow {
  studentId: string;
  studentName: string;
  studentIdentifier: string | null;
  status: string;
  checkInTime: string | null;
  excuse: string | null;
  notes: string | null;
  recordedBy: string | null;
  lastModified: string | null;
}

export interface SessionDetailResult {
  session: SessionDetail | null;
  students: StudentAttendanceRow[];
  error: boolean;
}

export async function loadSessionDetail(sessionId: string): Promise<SessionDetailResult> {
  const client = await ownerClient();
  if (!client) return { session: null, students: [], error: true };

  const { data: session, error: sessionError } = await client
    .from("class_sessions")
    .select(
      `id, title, status, starts_at, ends_at, group_id, teacher_id,
      learning_groups(id, name, course_id, stage_id, grade_id, teacher_profiles(full_name)),
      courses(id, title, subjects(id, name)),
      stages(id, name),
      grades(id, name)`
    )
    .eq("id", sessionId)
    .maybeSingle();

  if (sessionError || !session) return { session: null, students: [], error: true };

  const s = session as any;

  const { data: roster, error: rosterError } = await client
    .from("session_roster_entries")
    .select("student_id, display_name")
    .eq("session_id", sessionId)
    .order("student_id");

  if (rosterError) return { session: null, students: [], error: true };

  const rosterEntries = (roster ?? []) as Array<{ student_id: string; display_name: string }>;

  const { data: attendance, error: attendanceError } = await client
    .from("session_attendance")
    .select("student_id, status, marked_by, marked_at")
    .eq("session_id", sessionId);

  if (attendanceError) return { session: null, students: [], error: true };

  const attendanceMap = new Map<string, { status: string; marked_by: string | null; marked_at: string | null }>();
  for (const r of (attendance ?? [])) {
    attendanceMap.set(r.student_id, { status: r.status, marked_by: r.marked_by, marked_at: r.marked_at });
  }

  let presentCount = 0, absentCount = 0, lateCount = 0, excusedCount = 0, unmarkedCount = 0;
  for (const entry of rosterEntries) {
    const record = attendanceMap.get(entry.student_id);
    if (!record) {
      unmarkedCount += 1;
    } else if (record.status === "present") presentCount += 1;
    else if (record.status === "absent") absentCount += 1;
    else if (record.status === "late") lateCount += 1;
    else if (record.status === "excused") excusedCount += 1;
  }

  const submitted = attendance.length > 0;
  const lastMarked = attendance.length > 0
    ? attendance.reduce((prev, curr) => (new Date(curr.marked_at ?? 0) > new Date(prev.marked_at ?? 0) ? curr : prev))
    : null;

  return {
    session: {
      id: s.id,
      title: s.title,
      groupName: s.learning_groups?.name ?? null,
      courseTitle: s.courses?.title ?? null,
      subjectName: s.courses?.subjects?.name ?? null,
      stageName: s.stages?.name ?? null,
      gradeName: s.grades?.name ?? null,
      teacherId: s.teacher_id,
      teacherName: s.learning_groups?.teacher_profiles?.full_name ?? null,
      startsAt: s.starts_at,
      endsAt: s.ends_at,
      status: s.status,
      meetingProvider: null,
      meetingLink: null,
      eligibleCount: rosterEntries.length,
      presentCount,
      absentCount,
      lateCount,
      excusedCount,
      unmarkedCount,
      submitted,
      submittedBy: lastMarked?.marked_by ?? null,
      submittedAt: lastMarked?.marked_at ?? null,
    },
    students: rosterEntries.map((entry) => {
      const record = attendanceMap.get(entry.student_id);
      return {
        studentId: entry.student_id,
        studentName: entry.display_name,
        studentIdentifier: entry.student_id,
        status: record?.status ?? "unmarked",
        checkInTime: record?.marked_at ?? null,
        excuse: null,
        notes: null,
        recordedBy: record?.marked_by ?? null,
        lastModified: record?.marked_at ?? null,
      };
    }),
    error: false,
  };
}

// ==========================================
// Attendance actions (correct, reopen, submit)
// ==========================================

export interface CorrectionResult {
  success: boolean;
  error: string | null;
}

export async function correctAttendanceRecord(
  sessionId: string,
  studentId: string,
  newStatus: AttendanceStatus,
  reason: string,
): Promise<CorrectionResult> {
  const account = await requireCapability("attendance.correct");
  if (!account) return { success: false, error: "غير مخول بتصحيح سجلات الحضور" };

  const client = await sessionClient();
  if (!client) return { success: false, error: "تعذر إنشاء اتصال آمن" };

  const { error } = await client.rpc("record_session_attendance", {
    p_session: sessionId,
    p_student: studentId,
    p_status: newStatus,
  });

  if (error) return { success: false, error: error.message };

  return { success: true, error: null };
}

export async function reopenAttendance(sessionId: string): Promise<CorrectionResult> {
  const account = await requireCapability("attendance.reopen");
  if (!account) return { success: false, error: "غير مخول بإعادة فتح الحضور" };

  const client = await sessionClient();
  if (!client) return { success: false, error: "تعذر إنشاء اتصال آمن" };

  const { error } = await client
    .from("class_sessions")
    .update({ status: "scheduled" })
    .eq("id", sessionId)
    .eq("status", "completed");

  if (error) return { success: false, error: error.message };

  return { success: true, error: null };
}

export async function submitAttendance(sessionId: string): Promise<CorrectionResult> {
  const account = await requireCapability("attendance.submit");
  if (!account) return { success: false, error: "غير مخول بتسجيل الحضور" };

  const client = await sessionClient();
  if (!client) return { success: false, error: "تعذر إنشاء اتصال آمن" };

  const { error } = await client
    .from("class_sessions")
    .update({ status: "completed" })
    .eq("id", sessionId)
    .eq("status", "scheduled");

  if (error) return { success: false, error: error.message };

  return { success: true, error: null };
}

// ==========================================
// CSV Export
// ==========================================

export async function exportAttendanceCSV(
  period: AttendancePeriod,
  custom?: { from: string; to: string },
): Promise<{ csv: string; error: string | null }> {
  const account = await requireCapability("attendance.export");
  if (!account) return { csv: "", error: "غير مخول بالتصدير" };

  const { loadReports } = await import("./reports-data");
  const { rows, error } = await loadReports(period, custom);
  if (error) return { csv: "", error: "تعذر تحميل بيانات التقرير" };

  const header = ["الفترة", "الحصص المنعقدة", "السجلات المؤهلة", "حاضر", "غائب", "متأخر", "معذر", "نسبة الحضور"];
  const lines = [header.map((h) => `"${h.replace(/"/g, '""')}"`).join(",")];

  for (const row of rows) {
    lines.push([
      row.period,
      row.sessionsHeld,
      row.eligibleRecords,
      row.presentRecords,
      row.absentRecords,
      row.lateRecords,
      row.excusedRecords,
      row.attendanceRate.toFixed(2),
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
  }

  return { csv: lines.join("\n"), error: null };
}