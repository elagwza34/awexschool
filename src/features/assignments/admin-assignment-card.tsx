"use client";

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
  archived_at: string | null;
  course_id: string;
};
type Course = { id: string; title: string };
type Submission = {
  assignment_id: string;
  student_id: string;
  response: string;
  feedback: string | null;
  profiles: { display_name: string }[] | null;
};

export function AdminAssignmentCard({
  item,
  courses,
  role,
  submissions,
  today,
}: {
  item: Assignment;
  courses: Course[];
  role: string;
  submissions: Submission[];
  today: string;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const matching = submissions.filter(({ assignment_id }) => assignment_id === item.id);
  const open = !item.due_on || item.due_on >= today;
  const archived = Boolean(item.archived_at);

  return (
    <li key={item.id} className="soft-card space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{item.title}</h2>
        {archived ? <span className="text-xs font-semibold text-muted-foreground">مؤرشف</span> : null}
        {!archived && role !== "student" && (
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              تعديل
            </Button>
            <form
              action={archivePortalAssignment.bind(null, item.id, true)}
              onSubmit={(e) => { if (!window.confirm(`تأكد من أرشفة "${item.title}"؟`)) e.preventDefault(); }}
            >
              <Button variant="outline" size="sm" type="submit" className="text-destructive border-destructive">أرشفة</Button>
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
        courses={courses}
      />

      <p className="whitespace-pre-line break-words">{item.instructions}</p>
      {item.due_on && <p className="text-sm text-muted-foreground">آخر يوم للتسليم <bdi>{item.due_on}</bdi></p>}
      {matching.map((submission) => {
        const learner = submission.profiles?.[0] as { display_name: string } | null;
        return (
          <div className="rounded-lg bg-accent p-3" key={submission.student_id}>
            <p className="font-semibold">
              {role === "parent" && learner ? `${learner.display_name} · ` : ""}تم التسليم
            </p>
            {submission.feedback && (
              <p className="mt-1 whitespace-pre-line break-words text-sm">{submission.feedback}</p>
            )}
          </div>
        );
      })}
      {!archived && role === "student" && !matching.length && (open ? (
        <form action={submitPortalAssignment.bind(null, item.id)} className="grid gap-3">
          {selectedHidden(item.id)}
          <label className="grid gap-2 text-sm font-semibold">
            الإجابة
            <textarea className="field min-h-24 py-2" name="response" maxLength={10000} required />
          </label>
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

function AdminAssignmentEditDialog({ assignment, courses, open, onClose }: {
  assignment: Assignment; courses: Course[]; open: boolean; onClose: () => void;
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
            المقرر
            <select className="field" name="course" defaultValue={assignment.course_id} required>
              {courses.map((c) => (
                <option value={c.id} key={c.id}>{c.title}</option>
              ))}
            </select>
          </label>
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
