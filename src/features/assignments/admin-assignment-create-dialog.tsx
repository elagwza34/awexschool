"use client";

import { useState } from "react";
import { publishPortalAssignment } from "./live-assignment-actions";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";

type Course = { id: string; title: string };

export function AdminAssignmentCreateDialog({ courses, groups = false }: { courses: Course[]; groups?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!courses.length) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="justify-self-start">إضافة واجب</Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="soft-card grid gap-4 p-5 max-w-xl">
        <DialogHeader className="text-start">
          <DialogTitle>إضافة واجب جديد</DialogTitle>
          <DialogDescription>
            أنشئ واجبًا {groups ? "لمجموعتك" : "لأحد المقررات المنشورة"} وحدد عنوانه وتعليماته وآخر يوم للتسليم.
          </DialogDescription>
        </DialogHeader>
        <form action={publishPortalAssignment} className="grid gap-3">
          <label className="grid gap-2 text-sm font-semibold">
            {groups ? "المجموعة" : "المقرر"}
            <select className="field" name="course" defaultValue="" required>
              <option value="" disabled>{groups ? "اختر المجموعة" : "اختر المقرر"}</option>
              {courses.map((course) => (
                <option value={course.id} key={course.id}>{course.title}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            عنوان الواجب
            <input className="field" name="title" minLength={3} maxLength={160} required />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            التعليمات
            <textarea className="field min-h-24 py-2" name="instructions" minLength={5} maxLength={5000} required />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            آخر يوم للتسليم (اختياري)
            <input className="field" name="due" type="date" />
          </label>
          <div className="flex justify-start">
            <Button type="submit">نشر الواجب</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
