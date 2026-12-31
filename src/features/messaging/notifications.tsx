"use client";

import { useEffect, useRef, useState } from "react";
import { examDestination } from "@/features/exams/access";
import { useRouter } from "next/navigation";
import { Bell, BookOpen, CalendarDays, ClipboardCheck, Headphones, Megaphone, MessageSquare, Wallet } from "lucide-react";
import { NotificationMenu } from "./notification-menu";
import { dashboardFor } from "@/features/auth/dashboard-roles";
import { createClient } from "@/lib/supabase/browser";
import { conversationHref, conversationSelection } from "./conversation-link";
import { assignmentNoticeHref } from "@/features/assignments/assignment-selection";
import { useInbox } from "./inbox-provider";

type Notice = { event_key?:string; id: string; event_type: string; source_id: string | null; thread_id: string | null; detail: string | null; created_at: string; read_at: string | null };
const labels: Record<string, string> = {
  intro_review:"مراجعة فيديو تعريفي",intro_decision:"قرار الفيديو التعريفي",
  homework_exception:"طلب تمديد واجب", homework_exception_reply:"قرار تمديد واجب",
  guardian_exit:"طلب إغلاق حساب ولي أمر", guardian_exit_decision:"تحديث حالة حساب ولي الأمر",
  family_document_submitted:"مستند قرابة للمراجعة", family_document_review:"تحديث إثبات صلة القرابة",
  course_decision: "قرار مراجعة المقرر",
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
  operation_transfer:"قرار نقل المجموعة",operation_learner_record:"قرار تصحيح بيانات الطالب",
  operation_parent_review:"رد الإدارة على طلب مراجعة التواصل",
  family_link_decision:"صدر قرار طلب الربط الأسري", operation_pending:"طلب جديد للمراجعة", operation_excuse:"قرار طلب العذر",
  exam_review_requested:"مسودة اختبار تنتظر مراجعة الإدارة",
  operation_termination:"قرار مراجعة إنهاء التعاون", operation_inquiry:"رد الإدارة على الاستفسار المالي",
  operation_report:"قرار تقرير متابعة الطالب", operation_recommend:"قرار ترشيح التقوية",academic_update:"تحديث في متابعة الطالب",
  schedule_request:"طلب جديد بخصوص موعد حصة",schedule_reply:"رد الإدارة على طلب الجدول",schedule_cancelled:"ألغيت حصة مجدولة",
};
function destination(notice: Notice, roles: string[]) {
  const match=notice.event_type==="teacher_application"&&notice.event_key?.match(/^[a-f0-9-]{36}:(target|profile|file):([a-zA-Z]+|[0-9]+)(?::|$)/);
  if(match&&notice.source_id&&/^[a-f0-9-]{36}$/.test(notice.source_id)){
    const profile=match[1]==="profile";
    const hash="#correction-"+notice.source_id+"-"+(match[1]==="file"?"file"+match[2]:match[2]);
    if(roles.includes("admin"))return "/admin/people?tab=teacher&view="+(profile?"reviews":"applications")+"&application="+notice.source_id+hash;
    return (profile?"/account?portal=teacher":"/account/teacher")+hash;
  }
  const detail = "/notifications?notice=" + encodeURIComponent(notice.id);
  if(notice.event_type==="intro_review"&&roles.includes("admin"))return "/admin/people?tab=teacher&view=reviews#videos";
  if(notice.event_type==="intro_decision"&&roles.includes("teacher"))return "/account?portal=teacher#intro-video";
  if (notice.event_type==="homework_exception" && roles.includes("teacher")) return "/teacher/assignments";
  if (notice.event_type==="homework_exception_reply") return roles.includes("student")?"/student/assessments":"/parent/assignments";
  if (notice.event_type==="guardian_exit" && roles.includes("admin")) return "/admin/people?tab=parent";
  if (notice.event_type==="guardian_exit_decision" && roles.includes("parent")) return "/account?portal=parent#guardian-exit";
  if (roles.includes("admin") && notice.source_id && ["family_document_submitted", "operation_pending"].includes(notice.event_type))
    return "/admin/people?tab=student&view=lookup&q=" + encodeURIComponent(notice.source_id);
  if (notice.event_type==="operation_complaint" && roles.includes("parent") && !roles.includes("teacher")) return "/parent/help";
  if (["family_document_review","family_link_decision"].includes(notice.event_type) && roles.includes("parent")) return "/parent/children";
  if (notice.event_type === "announcement") return detail;
  if (roles.length === 1 && roles[0] === "teacher") {
    const {thread,ticket}=conversationSelection({thread:notice.thread_id,ticket:notice.event_type==="support_reply"?notice.source_id:null});
    if (ticket) return "/teacher/help?ticket="+ticket;
    if (thread) return "/teacher/inbox?thread="+thread;
    if (notice.event_type==="support_reply") return "/teacher/help";
    if (notice.event_type==="message") return "/teacher/inbox";
    if (notice.event_type==="schedule_cancelled") return "/teacher/sessions";
    if (notice.event_type==="academic_update") return "/teacher/progress";
    if (notice.event_type==="operation_excuse") return "/teacher/attendance";
    if (notice.event_type==="teacher_application") return "/account?portal=teacher";
    if (notice.event_type.startsWith("assignment_")) return assignmentNoticeHref("teacher",notice.source_id);
    if (notice.event_type.startsWith("remedial_")) return "/teacher/remedial-classes";
  }
  if (dashboardFor(roles)==="/student" && notice.event_type==="support_reply") {
    const {ticket}=conversationSelection({ticket:notice.source_id});
    return ticket?"/student/support?ticket="+ticket:"/student/support";
  }
  if(roles.includes("parent")&&["operation_transfer","operation_learner_record"].includes(notice.event_type))return "/parent/children";
  if(notice.event_type==="operation_parent_review"&&roles.includes("parent"))return "/parent/progress?student="+encodeURIComponent(notice.source_id??"");
  if(notice.event_type==="exam_review_requested") return "/exam-management?tab=exams&version="+encodeURIComponent(notice.source_id??"");
  if(["teacher_specialization","destination_review","production_review"].includes(notice.event_type))return "/account?portal=teacher";
  if(notice.event_type==="operation_pending") return "/admin#pending-title";
  if(notice.event_type==="operation_inquiry") return "/teacher/finance";
  if(notice.event_type==="operation_termination"||notice.event_type==="operation_complaint") return "/account?portal=teacher";
  if(notice.event_type==="operation_report"||notice.event_type==="operation_recommend") return "/teacher/progress";
  if(notice.event_type==="academic_update"||notice.event_type==="operation_excuse") {
    const student=notice.event_type==="academic_update"&&notice.source_id?"?student="+encodeURIComponent(notice.source_id):"";
    return roles.includes("parent")?"/parent/progress"+student:"/student/reports";
  }
  if(notice.event_type==="group_allocated") return roles.includes("teacher")?"/teacher/groups":"/student/groups";
  if(notice.event_type==="schedule_request") return "/admin/schedule";
  if(notice.event_type==="schedule_reply") return "/teacher/sessions";
  if(notice.event_type==="schedule_cancelled") return "/student/schedule";
  if (roles.includes("teacher")) {
    if (notice.event_type === "course_decision") return "/teacher/courses";
    if (notice.event_type === "remedial_teacher") return "/teacher/remedial-classes";
    if (notice.event_type === "assignment_submitted") return assignmentNoticeHref("teacher",notice.source_id);
    if (notice.event_type.startsWith("finance_teacher_")) return "/teacher/finance";
    if (roles.length === 1 && !notice.thread_id) {
      if (notice.event_type.startsWith("session_")) return "/teacher/sessions";
      if (notice.event_type.startsWith("exam_")) return "/teacher/assignments";
      if (notice.event_type.startsWith("finance_")) return "/teacher/finance";
    }
  }
  if (notice.thread_id) return conversationHref({ thread: notice.thread_id });
  if (notice.event_type === "support_reply" && notice.source_id) return conversationHref({ ticket: notice.source_id });
  if (notice.event_type === "teacher_application") return roles.includes("admin") ? "/admin/people?tab=teacher&view=applications" : "/account/teacher#application-status";
  if (notice.event_type.startsWith("finance_")) return dashboardFor(roles) === "/student" ? "/account#payments" : "/finance";
  if (notice.event_type.startsWith("exam_")) return examDestination(roles) ?? detail;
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
  return labels[notice.event_type] && notice.detail ? detail : null;
}

function notificationTarget(notice: Notice, roles: string[]) {
  const href = destination(notice, roles);
  if (!href || !/^\/(?![\\/])/.test(href)) return null;
  const area = href.split(/[/?#]/)[1];
  if (["admin", "teacher", "student", "parent"].includes(area) && !roles.includes(area)) return null;
  if (area === "exam-management" && !roles.some(role => role === "admin" || role === "manager")) return null;
  return href;
}

function noticeIcon(event: string) {
  if (event === "announcement") return Megaphone;
  if (event === "message") return MessageSquare;
  if (event === "support_reply") return Headphones;
  if (event.startsWith("finance_")) return Wallet;
  if (/^(session|schedule|attendance)_/.test(event)) return CalendarDays;
  if (/^(exam|assignment|homework)_/.test(event)) return ClipboardCheck;
  if (/^(course|remedial|academic|enrollment)_/.test(event)) return BookOpen;
  return Bell;
}

export function Notifications() {
  const inbox = useInbox();
  return inbox ? <AccountBell key={inbox.accountId} /> : null;
}

function AccountBell() {
  const inbox = useInbox();
  const accountId = inbox?.accountId;
  const [expanded, setExpanded] = useState(false);
  const router = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  const writing = useRef(false);
  const showHistory = expanded;
  const revision = inbox?.revision;
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [unread, setUnread] = useState<number | null>(null);
  const [limit, setLimit] = useState(5);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  const [readError, setReadError] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!accountId || revision === undefined || pending) return;
    let ignore = false;
    const client = createClient();
    void Promise.all([
      showHistory ? client.from("in_app_notifications").select("id,event_key,event_type,source_id,thread_id,detail,created_at,read_at")
        .eq("recipient_id", accountId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(limit) : Promise.resolve(null),
      client.from("in_app_notifications").select("id", { head: true, count: "exact" }).eq("recipient_id", accountId).is("read_at", null),
    ]).then(([history, count]) => {
      if (ignore || writing.current) return;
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
  }, [accountId, revision, limit, reload, showHistory, pending]);

  async function markAsRead(id: string | null) {
    if (!accountId || writing.current || id === "") return false;
    writing.current = true;
    setPending(true);
    setReadError(false);
    try {
      const client = createClient();
      const { data: changed, error: failure } = await client.rpc("mark_notifications_read", { p_id: id });
      if (failure || typeof changed !== "number") throw new Error("Read failed");
      // A zero result may mean another session read it, or access has been revoked.
      if (id !== null && changed === 0) {
        const check = await client.from("in_app_notifications").select("read_at")
          .eq("recipient_id", accountId).eq("id", id).maybeSingle();
        if (check.error || !check.data?.read_at) throw new Error("Read unavailable");
      }
      const now = new Date().toISOString();
      setNotices(rows => rows?.map(row =>
        !row.read_at && (id === null || row.id === id) ? { ...row, read_at: now } : row
      ) ?? null);
      setUnread(count => count === null ? null : Math.max(0, count - changed));
      return true;
    } catch {
      setReadError(true);
      return false;
    } finally {
      writing.current = false;
      setPending(false);
      setReload(value => value + 1);
    }
  }

  async function select(notice: Notice, href: string | null) {
    if (writing.current || !notice.id) return;
    const root = menu.current;
    if (!root?.open) return;
    const originalUrl = window.location.href;
    if (!notice.read_at && !await markAsRead(notice.id)) return;
    if (menu.current !== root || !root.open || window.location.href !== originalUrl) return;
    root.open = false;
    root.querySelector("summary")?.focus({ preventScroll: true });
    if (href) router.push(href);
  }

  if (!inbox) return null;
  const actions = <>
    <span aria-live="polite" className="text-xs text-muted-foreground">
      {unread === null ? "العدد غير متاح" : unread + " غير مقروء"}
    </span>
    <button type="button" className="min-h-11 text-xs font-semibold text-primary disabled:opacity-60"
      disabled={pending || !unread} onClick={() => void markAsRead(null)}>قراءة الكل</button>
  </>;

  return <NotificationMenu menuRef={menu} unread={unread} onExpand={setExpanded} actions={actions}>
    {readError && <p role="alert" className="p-3 text-destructive">تعذّر تسجيل القراءة. حاول مرة أخرى.</p>}
    {error && <p role="alert" className="p-3">تعذّر تحميل الإشعارات. <button type="button" onClick={() => setReload(value => value + 1)}>حاول مرة أخرى</button></p>}
    {notices === null ? <p className="p-4" role="status">جاري تحميل الإشعارات...</p> :
      !notices.length && !error ? <p className="p-4">لا توجد إشعارات.</p> : (
      <ul className="divide-y" aria-busy={pending}>{notices.map(notice => {
        const href = notificationTarget(notice, inbox.roles);
        const Icon = noticeIcon(notice.event_type);
        const unread = !notice.read_at;
        const style = "flex w-full min-w-0 items-start gap-3 px-3 py-3 text-start leading-6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary hover:brightness-95 " +
          (unread ? "bg-[#f3f4f6]" : "bg-white");
        const content = <>
          <Icon aria-hidden size={19} className="mt-1 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className={unread ? "block font-bold" : "block font-medium"}>{labels[notice.event_type] ?? "إشعار"}</span>
            {notice.detail && <span className="block whitespace-pre-wrap text-sm leading-6">{notice.detail}</span>}
            <time className="mt-1 block text-xs text-muted-foreground" dateTime={notice.created_at}>
              {new Date(notice.created_at).toLocaleString("ar-EG")}
            </time>
          </span>
          {unread && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary"><span className="sr-only">غير مقروء</span></span>}
        </>;
        return <li key={notice.id}>
          {href ? <a href={href} className={style} aria-disabled={pending} onClick={event => {
            event.preventDefault();
            void select(notice, href);
          }}>{content}</a> :
            <button type="button" className={style} disabled={pending} onClick={() => void select(notice, null)}>{content}</button>}
        </li>;
      })}</ul>
    )}
    {notices?.length === limit && <button type="button" className="min-h-11 w-full border-t text-primary underline"
      onClick={() => setLimit(value => value + 25)}>إشعارات أقدم</button>}
  </NotificationMenu>;
}
