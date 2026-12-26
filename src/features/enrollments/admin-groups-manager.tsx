"use client";

import { useActionState, useState, useTransition } from "react";
import { AdminRecords, AdminStatus } from "@/dashboards/admin/components/admin-records";
import Link from "next/link";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";
import { deleteLearningGroup } from "./group-admin-actions";
import { LiveGroupEditor, type EditableGroup, type StudentOption } from "./live-group-editor";

type GroupRow = EditableGroup & {
  course_title: string;
  member_ids: string[];
  held_seats: number;
};
type Option = { id: string; name: string };

const days = ["", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"];
const money = new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP" });

type GroupsPath = "/admin/groups" | "/admin/group-requests";

function DeleteGroupButton({
  groupId,
  name,
  redirectTo,
}: {
  groupId: string;
  name: string;
  redirectTo: GroupsPath;
}) {
  const [error, submit, pending] = useActionState(deleteLearningGroup.bind(null, groupId, redirectTo), "");
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="text-destructive" aria-label={`حذف مجموعة ${name}`}>
          حذف
        </Button>
      </DialogTrigger>
      <DialogContent size="sm" dir="rtl" className="sm:max-w-md">
        <DialogHeader className="text-start">
          <DialogTitle>حذف المجموعة</DialogTitle>
          <DialogDescription>{`هل تريد حذف مجموعة "${name}"؟ لا يمكن التراجع عن هذا الإجراء.`}</DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <form action={submit} className="flex flex-wrap gap-2">
          <Button type="submit" className="bg-destructive text-white hover:bg-destructive/90" disabled={pending}>
            {pending ? "جارٍ الحذف..." : "تأكيد الحذف"}
          </Button>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={pending}>
              إلغاء
            </Button>
          </DialogClose>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type LoadOptions = (id: string) => Promise<{ courses: Option[]; students: StudentOption[] } | null>;
function GroupEdit({
  group,
  loadOptions,
  redirectTo,
}: {
  group: GroupRow;
  loadOptions: LoadOptions;
  redirectTo: GroupsPath;
}) {
  const [options, setOptions] = useState<Awaited<ReturnType<LoadOptions>>>();
  const [busy, start] = useTransition();
  if (options)
    return (
      <LiveGroupEditor
        group={group}
        memberCount={group.member_ids.length}
        heldSeats={group.held_seats}
        {...options}
        redirectTo={redirectTo}
        openOnMount
      />
    );
  return (
    <>
      {options === null && <span role="alert">تعذر تحميل خيارات التعديل</span>}
      <Button
        disabled={busy}
        onClick={() =>
          start(async () => {
            try {
              setOptions(await loadOptions(group.id));
            } catch {
              setOptions(null);
            }
          })
        }
      >
        {busy ? "جارٍ التحميل…" : "تعديل"}
      </Button>
    </>
  );
}

export function AdminGroupsManager({
  loadOptions,
  total,
  rows,
  courses,
  students,
  redirectTo,
  selectedGroup,
  saved,
}: {
  loadOptions?: LoadOptions;
  total?: number | null;
  rows: GroupRow[];
  courses: Option[];
  students: StudentOption[];
  redirectTo: GroupsPath;
  selectedGroup?: string;
  saved?: string;
}) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">إنشاء المجموعات متوقف مؤقتًا. يمكنك تعديل المجموعات الحالية.</p>
      {saved && (
        <p role="status" className="text-sm font-semibold text-primary">
          تم حفظ المجموعة.
        </p>
      )}

      <AdminRecords
        label="المجموعات التعليمية"
        total={total}
        initialOpen={selectedGroup}
        clear={["group"]}
        search="اسم المجموعة"
        filters={[{ key: "active", label: "حالة النشر", values: { "1": "منشورة", "0": "غير منشورة" } }]}
        columns={[
          { label: "المجموعة", sort: "name" },
          { label: "المقرر" },
          { label: "الحالة" },
          { label: "الطلاب من السعة" },
          { label: "المحجوزة / المتاحة" },
          { label: "الاشتراك", numeric: true },
          { label: "الموعد بتوقيت القاهرة" },
        ]}
        rows={rows.map((group) => ({
          id: group.id,
          title: group.name,
          cells: [
            group.name,
            group.course_title || "—",
            <AdminStatus key="state" tone={group.active ? "success" : "neutral"}>
              {group.active ? "منشورة" : "غير منشورة"}
            </AdminStatus>,
            <bdi key="capacity" dir="ltr">
              {group.member_ids.length} / {group.capacity}
            </bdi>,
            <bdi key="available" dir="ltr">
              {group.held_seats} / {Math.max(0, group.capacity - group.member_ids.length - group.held_seats)}
            </bdi>,
            money.format(group.fee_minor / 100),
            days[group.weekday] + " · " + group.starts_at_local.slice(0, 5),
          ],
          actions: (
            <>
              {loadOptions ? (
                <GroupEdit group={group} loadOptions={loadOptions} redirectTo={redirectTo} />
              ) : (
                <LiveGroupEditor
                  group={group}
                  memberCount={group.member_ids.length}
                  heldSeats={group.held_seats}
                  courses={courses}
                  students={students.filter(({ id }) => !group.member_ids.includes(id))}
                  redirectTo={redirectTo}
                  openOnMount={selectedGroup === group.id}
                />
              )}
              <DeleteGroupButton groupId={group.id} name={group.name} redirectTo={redirectTo} />
              <Button asChild variant="ghost">
                <Link href={`/admin/attendance?group=${group.id}`}>الحضور</Link>
              </Button>
            </>
          ),
        }))}
      />
    </div>
  );
}
