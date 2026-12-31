import { InstructionForm } from "@/features/attendance/instruction-form";
import { getAccount } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { loadSessionDetail } from "@/features/attendance/lib/admin-attendance-data";
import { AttendanceStatusBadge } from "@/features/attendance/components/AttendanceStatusBadge";

export const dynamic = "force-dynamic";

export default async function SessionDetailPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const account = await getAccount();
  if (!account?.roles.some((r) => r === "admin" || r === "owner")) {
    redirect("/account");
  }

  const { sessionId } = await params;
  const result = await loadSessionDetail(sessionId);

  if (result.error || !result.session) {
    return (
      <main id="main-content" className="dashboard-width space-y-5 py-5" dir="rtl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold">تفاصيل حضور الحصة</h1>
          <Link href="/admin/attendance" className="min-h-11 inline-flex items-center rounded-md border border-border px-3 text-sm hover:bg-secondary">
            العودة إلى الحضور والغياب
          </Link>
        </div>
        <div className="soft-card p-8 text-center">
          <p role="alert" className="text-sm font-semibold text-destructive">
            الجلسة غير موجودة أو تعذر تحميل بياناتها.
          </p>
        </div>
      </main>
    );
  }

  const { session, students } = result;

  return (
    <main id="main-content" className="dashboard-width space-y-5 py-5" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/attendance"
            className="min-h-10 inline-flex items-center gap-2 rounded-md border border-border px-2 py-1 text-sm text-primary hover:bg-secondary hover:text-primary-foreground"
          >
            ← العودة إلى الحضور والغياب
          </Link>
          <h1 className="text-2xl font-bold mt-2">{session.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            تفاصيل الحصة وسجل الحضور والغياب
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="soft-card p-4">
          <p className="text-xs text-muted-foreground">المدرس</p>
          <p className="font-semibold">{session.teacherName ?? "غير محدد"}</p>
        </div>
        <div className="soft-card p-4">
          <p className="text-xs text-muted-foreground">المجموعة / المقرر</p>
          <p className="font-semibold">
            {session.groupName ?? "غير محدد"} {session.courseTitle ? "· " + session.courseTitle : ""}
          </p>
        </div>
        <div className="soft-card p-4">
          <p className="text-xs text-muted-foreground">التاريخ والوقت</p>
          <p className="font-semibold text-[11px]">{formatDateTime(session.startsAt)}</p>
        </div>
        <div className="soft-card p-4">
          <p className="text-xs text-muted-foreground">حالة التسجيل</p>
          <AttendanceStatusBadge status={session.submitted ? "completed" : "awaiting"} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-6 mt-4">
        <div className="soft-card p-4">
          <p className="text-xs text-muted-foreground">المستحقون</p>
          <p className="font-bold tabular-nums">{session.eligibleCount}</p>
        </div>
        <div className="soft-card p-4">
          <p className="text-xs text-muted-foreground text-[#3d6b35]">حاضر</p>
          <p className="font-bold tabular-nums text-[#3d6b35]">{session.presentCount}</p>
        </div>
        <div className="soft-card p-4">
          <p className="text-xs text-muted-foreground text-[#8f2d2d]">غائب</p>
          <p className="font-bold tabular-nums text-[#8f2d2d]">{session.absentCount}</p>
        </div>
        <div className="soft-card p-4">
          <p className="text-xs text-muted-foreground text-[#8a6d1b]">متأخر</p>
          <p className="font-bold tabular-nums text-[#8a6d1b]">{session.lateCount}</p>
        </div>
        <div className="soft-card p-4">
          <p className="text-xs text-muted-foreground text-[#1d4ed8]">معذر</p>
          <p className="font-bold tabular-nums text-[#1d4ed8]">{session.excusedCount}</p>
        </div>
        <div className="soft-card p-4">
          <p className="text-xs text-muted-foreground text-[#6b6b6b]">غير مسجل</p>
          <p className="font-bold tabular-nums text-[#6b6b6b]">{session.unmarkedCount}</p>
        </div>
      </div>

      {account.roles.includes("admin") && <InstructionForm key={sessionId} session={sessionId} />}
      <section className="soft-card overflow-hidden mt-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse border border-border">
            <caption className="sr-only">سجل حضور الطلاب لهذه الحصة</caption>
            <thead className="border-b bg-muted/50 text-[11px] text-muted-foreground uppercase tracking-wider">
              <tr>
                <th scope="col" className="text-right p-3">اسم الطالب</th>
                <th scope="col" className="text-center p-3">الحالة</th>
                <th scope="col" className="text-center p-3">وقت التسجيل</th>
                <th scope="col" className="text-right p-3">مسجل بواسطة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {students.map((student) => (
                <tr key={student.studentId} className="border-b border-border hover:bg-muted/50">
                  <td className="p-3 font-semibold">{student.studentName}</td>
                  <td className="text-center p-3">
                    <AttendanceStatusBadge status={student.status} />
                  </td>
                  <td className="text-center p-3 text-[11px] text-muted-foreground">
                    {student.checkInTime ? formatDateTime(student.checkInTime) : "—"}
                  </td>
                  <td className="text-right p-3 text-[11px] text-muted-foreground">
                    {student.recordedBy ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {students.length === 0 && (
          <div className="p-8 text-center">
            <p className="text-sm text-muted-foreground">لا يوجد طلاب مسجلين في هذه الحصة.</p>
          </div>
        )}
      </section>

      {session.submittedBy && (
        <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
          <span>آخر تحديث: {formatDateTime(session.submittedAt ?? "")}</span>
          <span>بواسطة: {session.submittedBy}</span>
        </div>
      )}
    </main>
  );
}

function formatDateTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleDateString("ar-EG", {
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Cairo",
    });
  } catch {
    return isoString;
  }
}
