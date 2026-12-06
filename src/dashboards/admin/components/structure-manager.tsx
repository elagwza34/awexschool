"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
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
import { saveStructureItem, deleteStructureItem } from "@/features/structure/structure-actions";

type Kind = "stages" | "grades" | "subjects";
type Item = { id: string; name: string; stage_id?: string | null };
type Stage = { id: string; name: string };

function EditItemDialog({ kind, item }: { kind: Kind; item: Item }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm">
          <Pencil aria-hidden="true" />
          تعديل
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>تعديل الاسم</DialogTitle>
          <DialogDescription>عدّل اسم العنصر ثم احفظ.</DialogDescription>
        </DialogHeader>
        <form action={saveStructureItem} className="grid gap-3">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={item.id} />
          <label className="grid gap-1 text-sm font-semibold">
            الاسم
            <input className="field" name="name" defaultValue={item.name} required minLength={2} maxLength={80} />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">حفظ</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteItemDialog({ kind, item }: { kind: Kind; item: Item }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 aria-hidden="true" />
          حذف
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>حذف العنصر</DialogTitle>
          <DialogDescription>
            سيتم حذف «{item.name}». لا يمكن التراجع. قد يُرفض الحذف إن كانت هناك بيانات مرتبطة.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            إلغاء
          </Button>
          <form action={deleteStructureItem}>
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="id" value={item.id} />
            <Button
              type="submit"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              تأكيد الحذف
            </Button>
          </form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function StructureManager({
  kind,
  items,
  stages,
}: {
  kind: Kind;
  items: Item[];
  stages: Stage[];
}) {
  const stageName = (id?: string | null) =>
    stages.find((stage) => stage.id === id)?.name ?? "";

  return (
    <div className="space-y-4">
      <form action={saveStructureItem} className="soft-card flex flex-wrap items-end gap-2 p-4">
        <input type="hidden" name="kind" value={kind} />
        <label className="grid min-w-40 flex-1 gap-1 text-sm font-semibold">
          الاسم
          <input className="field" name="name" required minLength={2} maxLength={80} />
        </label>
        {kind === "grades" && (
          <label className="grid gap-1 text-sm font-semibold">
            المرحلة
            <select className="field" name="stage_id" required>
              <option value="">اختر المرحلة</option>
              {stages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button type="submit">إضافة</Button>
      </form>

      {items.length ? (
        <ul className="divide-y rounded-lg border bg-white">
          {items.map((item) => (
            <li key={item.id} className="flex min-w-0 items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate font-semibold">{item.name}</p>
                {kind === "grades" && item.stage_id && (
                  <p className="text-xs text-muted-foreground">{stageName(item.stage_id)}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <EditItemDialog kind={kind} item={item} />
                <DeleteItemDialog kind={kind} item={item} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">لا توجد عناصر بعد.</p>
      )}
    </div>
  );
}