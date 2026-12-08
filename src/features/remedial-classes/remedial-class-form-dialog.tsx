"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";
import { updateRemedialClass } from "./actions";

type Grade = {
  id: string;
  name: string;
  stages: unknown;
};
type Subject = { id: string; name: string };
type Teacher = { user_id: string; full_name: string; subject_id: string };

type RemedialClassRow = {
  id: string;
  name: string;
  grade_id: string;
  subject_id: string;
  teacher_id: string | null;
  capacity: number;
  starts_on: string;
  ends_on: string;
  description: string;
  objectives: string;
};

type RemedialClassFormDialogProps = {
  path: string;
  selected: RemedialClassRow | null;
  canEdit: boolean;
  grades: Grade[] | null;
  subjects: Subject[] | null;
  formTeachers: Teacher[] | null;
};

export function RemedialClassFormDialog({
  path,
  selected,
  canEdit,
  grades,
  subjects,
  formTeachers,
}: RemedialClassFormDialogProps) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const label = canEdit ? "تعديل الفصل" : "إنشاء فصل تقوية";

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    await updateRemedialClass(path, form);
    setPending(false);
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button">{label}</Button>
      </DialogTrigger>
      <DialogContent
        dir="rtl"
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain sm:max-w-2xl sm:p-6"
      >
        <DialogHeader className="pe-12 text-start">
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {canEdit
              ? "عدّل بيانات الفصل ثم اضغط حفظ."
              : "أضف فصل تقوية جديدًا وحدد صفّه ومادته ومدرسه وسعته وتواريخه."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-3">
          <input type="hidden" name="operation" value="save" />
          <input
            type="hidden"
            name="class"
            value={canEdit ? selected!.id : ""}
          />
          <label className="grid min-w-0 gap-1 text-sm font-semibold">
            اسم الفصل
            <input
              name="name"
              required
              minLength={3}
              maxLength={120}
              className="field"
              defaultValue={selected?.name ?? ""}
            />
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">
            المرحلة والصف
            <select
              name="grade"
              required
              className="field"
              defaultValue={selected?.grade_id ?? ""}
            >
              <option value="" disabled>اختر الصف</option>
              {grades?.map((row) => (
                <option key={row.id} value={row.id}>
                  {(row.stages as { name?: string } | null)?.name} {row.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">
            المادة
            <select
              name="subject"
              required
              className="field"
              defaultValue={selected?.subject_id ?? ""}
            >
              <option value="" disabled>اختر المادة</option>
              {subjects?.map((row) => (
                <option key={row.id} value={row.id}>{row.name}</option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">
            المدرس (الكابستي)
            <select
              name="teacher"
              className="field"
              defaultValue={selected?.teacher_id ?? ""}
            >
              <option value="" disabled>اختر المدرس</option>
              {formTeachers?.map((row) => (
                <option key={row.user_id} value={row.user_id}>
                  {row.full_name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">
            السعة
            <input
              name="capacity"
              type="number"
              required
              min={1}
              max={500}
              className="field"
              defaultValue={selected?.capacity ?? ""}
            />
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">
            تاريخ البداية
            <input
              name="start"
              type="date"
              required
              className="field"
              defaultValue={selected?.starts_on ?? ""}
            />
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">
            تاريخ النهاية
            <input
              name="end"
              type="date"
              required
              className="field"
              defaultValue={selected?.ends_on ?? ""}
            />
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">
            الوصف
            <textarea
              name="description"
              maxLength={2000}
              className="field"
              defaultValue={selected?.description ?? ""}
            />
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-semibold">
            الأهداف
            <textarea
              name="objectives"
              maxLength={2000}
              className="field"
              defaultValue={selected?.objectives ?? ""}
            />
          </label>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "جارٍ الحفظ…" : "حفظ الفصل"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
