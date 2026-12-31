"use client";
import { ResponsiveFilters } from "@/shared/components/ui/responsive-filters";
import { TeacherAvatar } from "@/shared/components/teacher-avatar";
import { useState } from "react";
import { Badge, EmptyState } from "@/shared/components/shared";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";
import { Panel } from "@/dashboards/shared/dashboard-panels";
import { useEnrollmentPreview } from "@/features/enrollments/context";
import { usePermissions } from "@/dashboards/shared/permissions-context";
import { grades, getGrade, getSubject, stages, subjects } from "@/features/catalog/mock-data";
import { courseTrackLabels, type CourseTrack } from "@/features/catalog/types";
import { ContentEditor } from "./editor";
import { ContentField } from "./fields";
import { CourseContentPreview } from "./preview";
import { useContent } from "./context";
import { contentStatuses } from "./logic";
import type { ContentRecord, ContentRole, ContentResult } from "./types";

function PreviewDialog({
  record,
  published = false,
}: {
  record: ContentRecord;
  published?: boolean;
}) {
  const course = published ? record.published : record.working;
  if (!course) return null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          {published ? "معاينة النسخة المنشورة" : "معاينة نسخة العمل"}
        </Button>
      </DialogTrigger>
      <DialogContent
        dir="rtl"
        className="max-h-[90vh] overflow-y-auto sm:max-w-3xl"
      >
        <DialogHeader>
          <DialogTitle>{course.title}</DialogTitle>
          <DialogDescription>
            {published
              ? "نسخة معتمدة في المحاكاة فقط."
              : "نسخة العمل للمراجعة؛ لا تظهر للطلاب قبل اعتمادها."}{" "}
            لا يوجد نشر للموقع العام أو تحميل موارد فعلي.
          </DialogDescription>
        </DialogHeader>
        <CourseContentPreview course={course} />
      </DialogContent>
    </Dialog>
  );
}
function ReasonAction({
  record,
  action,
  role,
  disabled,
}: {
  record: ContentRecord;
  action: "changes" | "unpublish";
  role: ContentRole;
  disabled: boolean;
}) {
  const { transition } = useContent();
  const [open, setOpen] = useState(false),
    [reason, setReason] = useState(""),
    [error, setError] = useState("");
  const label = action === "changes" ? "طلب تعديلات" : "إيقاف النشر التجريبي";
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        setReason("");
        setError("");
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" disabled={disabled}>
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {action === "changes"
              ? "أوضح المطلوب للمدرس. آخر نسخة منشورة ستبقى ظاهرة للطلاب."
              : "سيختفي المقرر من مكتبة الطالب التجريبية؛ المسودة تبقى ويمكن مراجعتها ونشرها مجددًا."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            const result = transition(record.working.id, action, role, reason);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setOpen(false);
          }}
        >
          <ContentField label="سبب الإجراء">
            <textarea
              className="field min-h-24"
              required
              minLength={3}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </ContentField>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit">تأكيد الإجراء</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
function ContentCard({
  record,
  role,
}: {
  record: ContentRecord;
  role: ContentRole;
}) {
  const { transition } = useContent();
  const registry = useEnrollmentPreview();
  const { can } = usePermissions();
  const [result, setResult] = useState<ContentResult>();
  const course = record.working;
  const enabled = role === "admin"
    ? registry.isEntityActive("admin", "preview-admin")
    : role !== "teacher" || registry.isEntityActive("teacher", "ahmed-hassan");
  return (
    <article
      className="min-w-0 space-y-3 rounded-lg border p-3 sm:p-4"
      data-content-id={course.id}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="break-words font-bold">{course.title}</h3>
        <Badge>{contentStatuses[record.status]}</Badge>
      </div>
      <p className="flex items-center gap-2 text-xs leading-7 text-muted-foreground">
        <TeacherAvatar teacherId={course.teacherId} className="size-6" />
        <span>
          {getGrade(course.gradeId)?.name} · {courseTrackLabels[course.track ?? "arabic"]} · {getSubject(course.subjectId)?.name}{" "}
          ·{" "}
          {
            registry.accounts.find(
              (a) => a.kind === "teacher" && a.entityId === course.teacherId,
            )?.name
          }
        </span>
      </p>
      <p className="text-sm">
        {course.units.length} وحدات ·{" "}
        {course.units.reduce((sum, u) => sum + u.lessons.length, 0)} دروس · نسخة
        العمل {record.revision}
        {record.publishedRevision !== undefined
          ? ` · المنشورة ${record.publishedRevision}`
          : " · غير منشور للطلاب"}
      </p>
      {record.reviewNote && (
        <p className="whitespace-pre-wrap break-words rounded-md bg-secondary/50 p-3 text-sm leading-7">
          ملاحظة الإدارة: {record.reviewNote}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <ContentEditor record={record} role={role} />
        <PreviewDialog record={record} />
        {record.published && <PreviewDialog record={record} published />}
        {can(role, "content:submit") && (record.status === "draft" || record.status === "changes") && (
          <Button
            disabled={!enabled}
            onClick={() => setResult(transition(course.id, "submit", role))}
          >
            إرسال للمراجعة
          </Button>
        )}
        {can(role, "content:withdraw") && record.status === "review" && (
          <Button
            variant="outline"
            disabled={!enabled}
            onClick={() => setResult(transition(course.id, "withdraw", role))}
          >
            سحب للمسودة
          </Button>
        )}
        {can(role, "content:approve") && record.status === "review" && (
            <Button
              disabled={!enabled}
              onClick={() => setResult(transition(course.id, "approve", role))}
            >
              اعتماد ونشر تجريبي
            </Button>
        )}
        {can(role, "content:changes") && record.status === "review" && (
            <ReasonAction
              record={record}
              role={role}
              action="changes"
              disabled={!enabled}
            />
        )}
        {can(role, "content:unpublish") && record.published && (
          <ReasonAction
            record={record}
            role={role}
            action="unpublish"
            disabled={!enabled}
          />
        )}
      </div>
      {result && (
        <p role={result.ok ? "status" : "alert"} className="text-sm leading-7">
          {result.ok ? "تم تحديث حالة المحتوى في المعاينة." : result.error}
        </p>
      )}
    </article>
  );
}
export function ContentWorkspace({
  role,
  curriculum = false,
}: {
  role: ContentRole;
  curriculum?: boolean;
}) {
  const { records } = useContent();
  const { accounts, teacherSubjects } = useEnrollmentPreview();
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [grade, setGrade] = useState(""),
    [stage, setStage] = useState(""),
    [subject, setSubject] = useState(""),
    [track, setTrack] = useState(""),
    [teacher, setTeacher] = useState("");
  const stageGrades = stage ? grades.filter((item) => item.stageId === stage) : grades;
  const subjectTeacher = subject && accounts.find(
    (account) => account.kind === "teacher" && teacherSubjects[account.entityId] === subject,
  );
  const defaults = curriculum ? {
    gradeId: grade || (stage ? stageGrades[0]?.id : undefined) || "preparatory-1",
    track: (track || "arabic") as CourseTrack,
    teacherId: (subjectTeacher && subjectTeacher.entityId) || "ahmed-hassan",
  } : undefined;
  const visible = records.filter(
    (r) =>
      (role !== "teacher" || r.working.teacherId === "ahmed-hassan") &&
      r.working.title.includes(query.trim()) &&
      (!status || r.status === status) &&
      (!grade || r.working.gradeId === grade) &&
      (!stage || getGrade(r.working.gradeId)?.stageId === stage) &&
      (!subject || r.working.subjectId === subject) &&
      (!track || (r.working.track ?? "arabic") === track) &&
      (!teacher || r.working.teacherId === teacher),
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{curriculum ? "إدارة المناهج" : "إدارة المحتوى"}</h1>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground">
            {curriculum
              ? "اختار المرحلة والصف والمسار والمادة، ثم جهّز المقررات وراجعها. التعديلات مؤقتة داخل اللوحات."
              : "جهّز المقرر ووحداته ودروسه وموارده، ثم راجع النسخة قبل اعتمادها. كل التعديلات مؤقتة داخل اللوحات فقط."}
          </p>
        </div>
        {curriculum && subject && !subjectTeacher ? (
          <p role="status" className="text-sm text-muted-foreground">المادة دي محتاجة مدرس مسند قبل إنشاء مقرر.</p>
        ) : <ContentEditor role={role} defaults={defaults} />}
      </div>
      <Panel
        title={curriculum ? "مقررات المنهج" : "المقررات والمراجعات"}
        subtitle="النسخ المعتمدة متاحة للمجموعات والحصص والواجبات داخل اللوحات. المسودات لا تغيّر المحتوى الذي يراه الطلاب."
      >
        <div className={curriculum
          ? "mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          : "mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(0,1fr))]"}>
          <ContentField label="بحث المحتوى">
            <input
              className="field"
              type="search"
              maxLength={160}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </ContentField>
          <ResponsiveFilters values={{stage,status,grade,subject,track,teacher}} apply={v=>{if(v.stage!==undefined)setStage(v.stage);if(v.status!==undefined)setStatus(v.status);if(v.grade!==undefined)setGrade(v.grade);if(v.subject!==undefined)setSubject(v.subject);if(v.track!==undefined)setTrack(v.track);if(v.teacher!==undefined)setTeacher(v.teacher);}}>{(draft,update)=><>{curriculum && (
            <ContentField label="المرحلة الدراسية">
              <select className="field" value={draft.stage} onChange={(e) => {
                update({stage:e.target.value,grade:""});
              }}>
                <option value="">كل المراحل</option>
                {stages.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </ContentField>
          )}
          <ContentField label="حالة المحتوى">
            <select
              className="field"
              value={draft.status}
              onChange={(e) => update({status:e.target.value})}
            >
              <option value="">كل الحالات</option>
              {Object.entries(contentStatuses).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </ContentField>
          <ContentField label="تصفية صف المحتوى">
            <select
              className="field"
              value={draft.grade}
              onChange={(e) => update({grade:e.target.value})}
            >
              <option value="">كل الصفوف</option>
              {(draft.stage?grades.filter(g=>g.stageId===draft.stage):grades).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </ContentField>
          {curriculum && (
            <ContentField label="مادة المنهج">
              <select className="field" value={draft.subject} onChange={(e) => update({subject:e.target.value})}>
                <option value="">كل المواد</option>
                {subjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </ContentField>
          )}
          <ContentField label="تصفية مسار المحتوى">
            <select className="field" value={draft.track} onChange={(e) => update({track:e.target.value})}>
              <option value="">كل المسارات</option>
              {Object.entries(courseTrackLabels).map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </ContentField>
          {role !== "teacher" && (
            <ContentField label="تصفية مدرس المحتوى">
              <select
                className="field"
                value={draft.teacher}
                onChange={(e) => update({teacher:e.target.value})}
              >
                <option value="">كل المدرسين</option>
                {accounts
                  .filter((a) => a.kind === "teacher")
                  .map((a) => (
                    <option key={a.id} value={a.entityId}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </ContentField>
          )}
        </>}</ResponsiveFilters></div>
        <div className="grid gap-3">
          {visible.map((record) => (
            <ContentCard key={record.working.id} record={record} role={role} />
          ))}
        </div>
        {!visible.length && <EmptyState title="لا توجد مقررات مطابقة" />}
      </Panel>
    </div>
  );
}
