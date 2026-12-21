import Link from "next/link";
import { OperationForm } from "@/features/teachers/operation-form";
import { redirect } from "next/navigation";
import {
  getAccount,
  sessionClient,
} from "@/lib/supabase/server";

import { loadAttendanceData, type AttendanceRole } from "./attendance-data.ts";

const statuses: Record<string, string> = {
  present: "حاضر",
  absent: "غائب",
  late: "متأخر",
  excused: "غياب بعذر معتمد",
};

const date = new Intl.DateTimeFormat("ar-EG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Cairo",
});

const labelFor = (status?: string) =>
  statuses[status ?? ""] ?? "غير مسجل";

function attendanceError() {
  return (
    <p role="alert" className="soft-card p-4">
      تعذّر تحميل الحضور. برجاء المحاولة مرة أخرى.
    </p>
  );
}

export async function LiveAttendance({
  role,
  searchParams,
}: {
  role: Extract<AttendanceRole, "parent">;
  searchParams: Promise<{
    session?: string;
    student?: string | string[];
    message?: string;
  }>;
}) {
  const [account, params] = await Promise.all([
    getAccount(),
    searchParams,
  ]);

  if (role !== "parent" || !account?.roles.includes(role)) {
    redirect("/account");
  }

  const client = await sessionClient();
  const data = client
    ? await loadAttendanceData(client, {
        role,
        userId: account.user.id,
        sessionId: params.session,
        requestedLearner: params.student,
      }).catch(() => ({ state: "error" as const }))
    : { state: "error" as const };

  let body;
  if (data.state === "error") {
    body = attendanceError();
  } else if (data.state === "unavailable") {
    body = <p className="soft-card p-4" role="alert">الطالب المحدد غير متاح لهذا الحساب.</p>;
  } else if (data.state === "empty") {
    body = (
      <p className="soft-card p-4">
        لا توجد سجلات حضور متاحة حاليًا.
      </p>
    );
  } else {
    body = (
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.records.map((item) => {
          const { class_sessions: session, profiles: profile } = item;

          return (
            <li
              key={`${item.session_id}-${item.student_id}`}
              className="soft-card space-y-2 p-4"
            >
              <h2 className="font-bold">
                {session?.title ?? "حصة دراسية"}
              </h2>

              {role === "parent" && (
                <p className="text-sm">
                  {profile?.display_name ?? "طالب"}
                </p>
              )}

              <p className="text-sm font-semibold">
                {labelFor(item.status)}
              </p>
              {item.status==="absent"&&<OperationForm kind="excuse" student={item.student_id} resource={item.session_id}/>}

              {session && (
                <p className="text-sm text-muted-foreground">
                  {date.format(
                    new Date(session.starts_at)
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <main
      id="main-content"
      className="dashboard-width space-y-4 py-5"
    >
      <h1 className="text-2xl font-bold">
        الحضور والغياب
      </h1>

      {role === "parent" && params.student !== undefined && (
        <Link className="inline-flex min-h-11 items-center text-primary underline" href="/parent/attendance">حضور كل الأبناء</Link>
      )}
      {typeof params.student==="string"&&"records" in data&&
        <Link className="inline-flex min-h-11 items-center text-primary underline" href={"/parent/progress?student="+encodeURIComponent(params.student)}>تقارير الحضور والتصدير</Link>}
      {body}
    </main>
  );
}
