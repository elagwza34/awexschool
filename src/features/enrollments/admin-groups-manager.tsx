"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/shared/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/shared/components/ui/dialog";
import { deleteLearningGroup } from "./group-admin-actions";
import { LiveGroupEditor, type EditableGroup, type StudentOption } from "./live-group-editor";

type GroupRow = EditableGroup & {
  course_title: string;
  teacher_name: string;
  member_ids: string[];
  held_seats: number;
};
type Option = { id: string; name: string };

const days = ["", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"];
const money = new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP" });

type GroupsPath = "/admin/groups" | "/admin/group-requests";

function DeleteGroupButton({ groupId, name, redirectTo }: { groupId: string; name: string; redirectTo: GroupsPath }) {
  const [error, submit, pending] = useActionState(deleteLearningGroup.bind(null, groupId, redirectTo), "");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="text-destructive" aria-label={`حذف مجموعة ${name}`}>حذف</Button>
      </DialogTrigger>
      <DialogContent dir="rtl" className="sm:max-w-md">
        <DialogHeader className="text-start">
          <DialogTitle>حذف المجموعة</DialogTitle>
          <DialogDescription>{`هل تريد حذف مجموعة "${name}"؟ لا يمكن التراجع عن هذا الإجراء.`}</DialogDescription>
        </DialogHeader>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <form action={submit} className="flex flex-wrap gap-2">
          <Button type="submit" className="bg-destructive text-white hover:bg-destructive/90" disabled={pending}>{pending ? "جارٍ الحذف..." : "تأكيد الحذف"}</Button>
          <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>إلغاء</Button></DialogClose>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AdminGroupsManager({ rows, courses, teachers, students, redirectTo, selectedGroup, saved }: {
  rows: GroupRow[];
  courses: Option[];
  teachers: Option[];
  students: StudentOption[];
  redirectTo: GroupsPath;
  selectedGroup?: string;
  saved?: string;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <LiveGroupEditor redirectTo={redirectTo} courses={courses} teachers={teachers} students={students} memberCount={0} openOnMount={false} />
        {(!courses.length || !teachers.length) && <p className="text-sm text-muted-foreground">إنشاء مجموعة يحتاج مقررًا منشورًا ومدرسًا نشطًا.</p>}
      </div>
      {saved && <p role="status" className="text-sm font-semibold text-primary">تم حفظ المجموعة.</p>}
      {rows.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((group) => (
            <li key={group.id} className="min-w-0">
              <article className="soft-card flex h-full flex-col gap-4 p-4">
                <header className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="break-words text-lg font-bold leading-7">{group.name}</h2>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${group.active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
                      {group.active ? "منشورة" : "غير منشورة"}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">{group.course_title || "—"}</p>
                </header>
                <dl className="grid gap-2 text-sm">
                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">المدرس</dt><dd className="font-medium">{group.teacher_name || "—"}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">الطلاب من السعة</dt><dd className="font-medium tabular-nums" dir="ltr">{group.member_ids.length} / {group.capacity}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">المحجوزة / المتاحة</dt><dd className="font-medium tabular-nums" dir="ltr">{group.held_seats} / {Math.max(0, group.capacity - group.member_ids.length - group.held_seats)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">الاشتراك</dt><dd className="font-medium tabular-nums">{money.format(group.fee_minor / 100)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">الموعد بتوقيت القاهرة</dt><dd className="font-medium">{days[group.weekday]} · <bdi>{group.starts_at_local.slice(0, 5)}</bdi></dd></div>
                </dl>
                <footer className="mt-auto flex flex-wrap gap-2 border-t pt-3">
                  <LiveGroupEditor
                    group={group}
                    memberCount={group.member_ids.length}
                    courses={courses}
                    teachers={teachers}
                    students={students.filter(({ id }) => !group.member_ids.includes(id))}
                    redirectTo={redirectTo}
                    openOnMount={selectedGroup === group.id}
                  />
                  <DeleteGroupButton groupId={group.id} name={group.name} redirectTo={redirectTo} />
                  <Button asChild variant="ghost"><Link href={`/admin/attendance?group=${group.id}`}>الحضور</Link></Button>
                </footer>
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <p className="soft-card p-6 text-center text-muted-foreground">لا توجد مجموعات للعرض.</p>
      )}
    </div>
  );
}
