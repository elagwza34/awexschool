"use client";

import {HomeworkException,type HomeworkCase} from "./homework-exception";
import {Revisions} from "./revisions";
import { StudentAnswer } from "./student-answer";
import { useState } from "react";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/shared/components/ui/dialog";
import { AuthSubmit } from "@/features/auth/form-controls";
import {
  updatePortalAssignment,
  deletePortalAssignment,
  archivePortalAssignment,
  submitPortalAssignment,
} from "./live-assignment-actions";

type Assignment = {
  id: string;
  title: string;
  instructions: string;
  due_on: string | null;
  allow_late?: boolean;
  archived_at: string | null;
  course_id: string;
};
type Submission = {
  assignment_id: string;
  student_id: string;
  response: string;
  feedback: string | null;
  profiles: { display_name: string } | { display_name: string }[] | null;
};

export function AdminAssignmentCard({
  item,
  role,
  submissions,
  today, requestStudent, exceptions=[],
}: {
  item: Assignment;
  role: string;
  submissions: Submission[];
  today: string; requestStudent?:string; exceptions?:HomeworkCase[];
}) {
  const [editOpen, setEditOpen] = useState(false);
  const matching = submissions.filter(({ assignment_id }) => assignment_id === item.id);
  const extended=exceptions.find(row=>row.decision&&row.until_day&&row.due===item.due_on)?.until_day;
  const open = (extended && extended>=today) || item.allow_late || !item.due_on || item.due_on >= today;
  const archived = Boolean(item.archived_at);

  return (
    <li key={item.id} className="soft-card space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{item.title}</h2>
        {archived ? <span className="text-xs font-semibold text-muted-foreground">مؤرشف</span> : null}
        {role === "admin" && (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              تعديل
            </Button>
            <form
              action={archivePortalAssignment.bind(null, item.id, !archived)}
              onSubmit={(e) => { if (!archived && !window.confirm(`تأكد من أرشفة "${item.title}"؟`)) e.preventDefault(); }}
            >
              <Button variant="outline" size="sm" type="submit">{archived ? "استعادة" : "أرشفة"}</Button>
            </form>
            <form
              action={deletePortalAssignment.bind(null, item.id)}
              onSubmit={(e) => { if (!window.confirm(`تأكد من حذف "${item.title}" نهائيًا؟`)) e.preventDefault(); }}
            >
              <Button variant="outline" size="sm" type="submit" className="text-destructive border-destructive">حذف</Button>
            </form>
          </div>
        )}
      </div>

      <AdminAssignmentEditDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        assignment={item}
      />

      <p className="whitespace-pre-line break-words">{item.instructions}</p>
      {item.due_on && <p className="text-sm text-muted-foreground">آخر يوم للتسليم <bdi>{item.due_on}</bdi></p>}
      {item.allow_late && <p>التسليم المتأخر مسموح ويُسجّل بوقته الفعلي.</p>}
      {matching.map((submission) => {
        const learner = Array.isArray(submission.profiles) ? submission.profiles[0] : submission.profiles;
        return (
          <div className="rounded-lg bg-accent p-3" key={submission.student_id}>
            <p className="font-semibold">
              {role === "parent" && learner ? `${learner.display_name} · ` : ""}تم التسليم
            </p>
            {role === "student" && <p className="mt-1 whitespace-pre-line break-words text-sm">{submission.response}</p>}
            {role==="student"&&!archived&&<Revisions task={item.id} student={submission.student_id} open={open}/>}
            {submission.feedback && (
              <p className="mt-1 whitespace-pre-line break-words text-sm">{submission.feedback}</p>
            )}
          </div>
        );
      })}
      {!archived && extended && <p>الموعد بعد التمديد {extended} بتوقيت القاهرة</p>}
      {!archived && requestStudent && <HomeworkException task={item.id} student={requestStudent} latest={exceptions[0]} submitted={matching.length>0}/>}
      {!archived && role === "student" && !matching.length && (open ? (
        <form action={submitPortalAssignment.bind(null, item.id)} className="grid gap-3">
          {selectedHidden(item.id)}
          <StudentAnswer key={item.id} assignment={item.id}/>
          <AuthSubmit>تسليم الواجب</AuthSubmit>
        </form>
      ) : !archived && role === "student" && !matching.length ? (
        <p className="text-sm">انتهى وقت التسليم.</p>
      ) : null)}
    </li>
  );
}

function selectedHidden(id: string) {
  return <input type="hidden" name="selection" value={id} />;
}

function AdminAssignmentEditDialog({ assignment, open, onClose }: {
  assignment: Assignment; open: boolean; onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent dir="rtl" className="soft-card grid gap-4 p-5 max-w-xl">
        <DialogHeader className="text-start">
          <DialogTitle>تعديل الواجب</DialogTitle>
          <DialogDescription>عدّل بيانات الواجب.</DialogDescription>
        </DialogHeader>
        <form action={updatePortalAssignment.bind(null, assignment.id)} className="grid gap-3">
          <label className="grid gap-2 text-sm font-semibold">
            عنوان الواجب
            <input className="field" name="title" defaultValue={assignment.title} minLength={3} maxLength={160} required />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            التعليمات
            <textarea
              className="field min-h-24 py-2"
              name="instructions"
              minLength={5}
              maxLength={5000}
              required
              defaultValue={assignment.instructions}
            />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            آخر يوم للتسليم (اختياري)
            <input className="field" name="due" type="date" defaultValue={assignment.due_on ?? ""} />
          </label>
          <div className="flex justify-start">
            <Button type="submit">حفظ التعديل</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
