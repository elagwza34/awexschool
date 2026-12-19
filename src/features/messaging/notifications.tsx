"use client";

import { useCallback, useEffect, useState } from "react";
import { examDestination } from "@/features/exams/access";
import Link from "next/link";
import { Bell } from "lucide-react";
import { dashboardFor } from "@/features/auth/dashboard-roles";
import { createClient } from "@/lib/supabase/browser";
import { conversationHref } from "./conversation-link";
import { assignmentNoticeHref } from "@/features/assignments/assignment-selection";
import { useInbox } from "./inbox-provider";

type Notice = { id: string; event_type: string; source_id: string | null; thread_id: string | null; detail: string | null; created_at: string; read_at: string | null };
const labels: Record<string, string> = {
  message: "رسالة جديدة", announcement: "إعلان إداري", enrollment_active: "تم قبول التسجيل",
  enrollment_declined: "لم يُقبل التسجيل", assignment_new: "واجب جديد", assignment_submitted: "تم تسليم واجب",
  exam_published: "اختبار جديد", exam_reminder: "اختبار قريب", exam_rescheduled: "تغيير موعد الاختبار",
  exam_submitted: "تم تسليم الاختبار", exam_graded: "اكتمل التصحيح",
  exam_result: "نتيجة اختبار منشورة", exam_corrected: "تم تصحيح نتيجة الاختبار",
  finance_payment_submitted: "تم تقديم الدفع", finance_payment_confirmed: "تم اعتماد الدفع",
  finance_payment_rejected: "تم رفض الدفع", finance_activated: "تم تفعيل الاشتراك", finance_renewed: "تم تجديد الاشتراك",
  finance_expiring: "الاشتراك يوشك أن ينتهي", finance_expired: "انتهى الاشتراك",
  finance_refund_approved: "تم اعتماد الاسترداد", finance_refund_settled: "تم تسجيل الاسترداد",
  teacher_specialization:"قرار التخصص الإضافي",destination_review:"قرار تغيير وسيلة الاستلام",production_review:"قرار تعويض إنتاج المحتوى",
  finance_teacher_payout: "تم تسجيل صرف المستحقات",
  session_upcoming: "حصة قادمة", session_changed: "تم تعديل الحصة", session_cancelled: "تم إلغاء الحصة",
  attendance_changed: "تحديث الحضور", teacher_application: "تحديث طلب التدريس", support_reply: "رد على طلب الدعم",
  remedial_teacher: "إسناد فصل تقوية", remedial_membership: "إضافة إلى فصل تقوية",
  group_allocated: "تم اعتماد انضمام الطالب للمجموعة",
  operation_complaint:"رد الإدارة على الشكوى السرية",
  operation_parent_review:"رد الإدارة على طلب مراجعة التواصل",
  operation_pending:"طلب جديد للمراجعة", operation_excuse:"قرار طلب العذر",
  exam_review_requested:"مسودة اختبار تنتظر مراجعة الإدارة",
  operation_termination:"قرار مراجعة إنهاء التعاون", operation_inquiry:"رد الإدارة على الاستفسار المالي",
  operation_report:"قرار تقرير متابعة الطالب", operation_recommend:"قرار ترشيح التقوية",academic_update:"تحديث في متابعة الطالب",
  schedule_request:"طلب جديد بخصوص موعد حصة",schedule_reply:"رد الإدارة على طلب الجدول",schedule_cancelled:"ألغيت حصة مجدولة",
};
function destination(notice: Notice, roles: string[]) {
  if(notice.event_type==="operation_parent_review"&&roles.includes("parent"))return "/parent/progress?student="+encodeURIComponent(notice.source_id??"");
  if(notice.event_type==="exam_review_requested") return "/exam-management?tab=exams&version="+encodeURIComponent(notice.source_id??"");
  if(["teacher_specialization","destination_review","production_review"].includes(notice.event_type))return "/account?portal=teacher";
  if(notice.event_type==="operation_pending") return "/admin/approvals";
  if(notice.event_type==="operation_inquiry") return "/teacher/finance";
  if(notice.event_type==="operation_termination"||notice.event_type==="operation_complaint") return "/account?portal=teacher";
  if(notice.event_type==="operation_report"||notice.event_type==="operation_recommend") return "/teacher/progress";
  if(notice.event_type==="academic_update"||notice.event_type==="operation_excuse") {
    const student=notice.event_type==="academic_update"&&notice.source_id?"?student="+encodeURIComponent(notice.source_id):"";
    return roles.includes("parent")?"/parent/progress"+student:"/student/progress";
  }
  if(notice.event_type==="group_allocated") return roles.includes("teacher")?"/teacher/groups":"/student/courses";
  if(notice.event_type==="schedule_request") return "/admin/approvals";
  if(notice.event_type==="schedule_reply") return "/teacher/sessions";
  if(notice.event_type==="schedule_cancelled") return "/student/schedule";
  if (roles.includes("teacher")) {
    if (notice.event_type === "course_decision") return "/teacher/courses";
    if (notice.event_type === "remedial_teacher") return "/teacher/remedial-classes";
    if (notice.event_type === "assignment_submitted") return "/teacher/assignments";
    if (notice.event_type.startsWith("finance_teacher_")) return "/teacher/finance";
    if (roles.length === 1 && !notice.thread_id) {
      if (notice.event_type.startsWith("session_")) return "/teacher/sessions";
      if (notice.event_type.startsWith("exam_")) return "/teacher/assignments";
      if (notice.event_type.startsWith("finance_")) return "/teacher/finance";
    }
  }
  if (notice.thread_id) return conversationHref({ thread: notice.thread_id });
  if (notice.event_type === "support_reply" && notice.source_id) return conversationHref({ ticket: notice.source_id });
  if (notice.event_type === "teacher_application" && notice.source_id) return `/teachers/track?reference=${encodeURIComponent(notice.source_id)}`;
  if (notice.event_type.startsWith("finance_")) return dashboardFor(roles) === "/student" ? "/account#payments" : "/finance";
  if (notice.event_type.startsWith("exam_")) return examDestination(roles);
  if (notice.event_type === "announcement") return null;
  const academicRole = ["student", "parent", "teacher"].find((role) => roles.includes(role));
  if (academicRole && notice.event_type.startsWith("remedial_") && notice.source_id) {
    return `/${academicRole}/remedial-classes?class=${encodeURIComponent(notice.source_id)}`;
  }
  if (academicRole && notice.event_type.startsWith("assignment_")) {
    const role = notice.event_type === "assignment_submitted" && roles.includes("teacher") ? "teacher" : academicRole;
    return assignmentNoticeHref(role, notice.source_id);
  }
  if (academicRole && notice.event_type.startsWith("session_")) return `/${academicRole}/schedule`;
  if (academicRole && notice.event_type === "attendance_changed") {
    const route = `/${academicRole}/attendance`;
    const source = notice.source_id;
    return source && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(source)
      ? `${route}?session=${encodeURIComponent(source)}` : route;
  }
  if (academicRole && notice.event_type.startsWith("enrollment_")) return `/${academicRole}/courses`;
  return "/account";
}

export function Notifications() {
  const inbox = useInbox();
  return inbox ? <AccountBell key={inbox.accountId} /> : null;
}

function AccountBell() {
  const inbox = useInbox();
  const accountId = inbox?.accountId;
  const [expanded, setExpanded] = useState(false);
  const showHistory = expanded;
  const revision = inbox?.revision;
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [unread, setUnread] = useState<number | null>(null);
  const [limit, setLimit] = useState(5);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!accountId || revision === undefined) return;
    let ignore = false;
    const client = createClient();
    void Promise.all([
      showHistory ? client.from("in_app_notifications").select("id,event_type,source_id,thread_id,detail,created_at,read_at")
        .eq("recipient_id", accountId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(limit) : Promise.resolve(null),
      client.from("in_app_notifications").select("id", { head: true, count: "exact" }).eq("recipient_id", accountId).is("read_at", null),
    ]).then(([history, count]) => {
      if (ignore) return;
      setError(Boolean(history?.error || count.error || count.count === null));
      if (history) setNotices(history.data ?? []);
      setUnread(count.error ? null : count.count);
    }).catch(() => {
      if (ignore) return;
      setUnread(null);
      setNotices([]);
      setError(true);
    });
    return () => { ignore = true; };
  }, [accountId, revision, limit, reload, showHistory]);

  const markAsRead = useCallback(async (id?: string) => {
    setPending(true);
    const { error: failure } = await createClient().rpc("mark_notifications_read", { p_id: id ?? null });
    setPending(false);
    setError(Boolean(failure));
    if (!failure) setReload((value) => value + 1);
  }, []);

  if (!inbox) return null;
  const content = <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span aria-live="polite">{unread === null ? "عدد الإشعارات غير متاح" : `${unread} غير مقروء`}</span>
      <button type="button" className="min-h-11 text-primary underline" disabled={pending || !unread}
        onClick={() => void markAsRead()}>قراءة الكل</button>
    </div>
    {error && <p role="alert">تعذّر تحميل الإشعارات. <button type="button" onClick={() => setReload((value) => value + 1)}>حاول مرة أخرى</button></p>}
    {notices === null ? <p role="status">جاري تحميل الإشعارات...</p> : !notices.length && !error ? <p>لا توجد إشعارات.</p> : (
      <ul className="divide-y">{notices.map((notice) => {
        const href = destination(notice, inbox.roles);
        return <li key={notice.id} className="space-y-1 py-3">
          {href ? (
            <Link className="block min-h-11 break-words text-primary underline" href={href}>
              {labels[notice.event_type] ?? "إشعار"}{notice.read_at ? "" : " •"}
            </Link>
          ) : (
            <p className="block min-h-11 break-words font-semibold">
              {labels[notice.event_type] ?? "إشعار"}{notice.read_at ? "" : " •"}
            </p>
          )}
          {notice.detail && <p className="whitespace-pre-wrap break-words">{notice.detail}</p>}
          <time className="block text-xs" dateTime={notice.created_at}>{new Date(notice.created_at).toLocaleString("ar-EG")}</time>
          {!notice.read_at && <button type="button" className="min-h-11 text-primary underline" disabled={pending}
            onClick={() => void markAsRead(notice.id)}>تحديد كمقروء</button>}
        </li>;
      })}</ul>
    )}
    {notices?.length === limit && <button type="button" className="min-h-11 text-primary underline" onClick={() => setLimit((value) => value + 25)}>إشعارات أقدم</button>}
  </div>;

  return <details className="relative shrink-0" open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)}
    onKeyDown={(event) => {
      if (event.key !== "Escape" || !expanded) return;
      event.stopPropagation();
      setExpanded(false);
      event.currentTarget.querySelector("summary")?.focus();
    }}>
    <summary aria-label={unread ? `الإشعارات، غير مقروءة: ${unread}` : "الإشعارات"}
      className="relative grid size-11 cursor-pointer list-none place-items-center rounded-lg hover:bg-secondary focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
      <Bell size={21} aria-hidden="true" />
      {unread !== null && unread > 0 && <span aria-hidden="true" className="absolute end-0 top-0 rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">{unread > 99 ? "99+" : unread}</span>}
    </summary>
    <section className="absolute end-0 z-30 max-h-[min(65dvh,32rem)] w-[min(85vw,22rem)] overflow-y-auto rounded-lg border bg-white p-4 shadow-lg max-sm:fixed max-sm:inset-x-3 max-sm:w-auto">{content}</section>
  </details>;
}
