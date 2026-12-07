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
import { createClient } from "@/lib/supabase/browser";
import { saveStructureItem, deleteStructureItem, uploadStageImage } from "@/features/structure/structure-actions";

type Kind = "stages" | "grades" | "subjects";
type Item = { id: string; name: string; stage_id?: string | null; image_path?: string | null };
type Stage = { id: string; name: string };

function stageImageUrl(path?: string | null) {
  if (!path) return "";
  try {
    return createClient().storage.from("stage-images").getPublicUrl(path).data.publicUrl;
  } catch {
    return "";
  }
}

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const max = 1280;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.8),
    );
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } catch {
    return file;
  }
}

function ImageField({
  value,
  onChange,
}: {
  value: string;
  onChange: (path: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handle(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const data = new FormData();
      data.set("file", await compressImage(file));
      const result = await uploadStageImage(data);
      if (result?.path) {
        onChange(result.path);
      } else {
        setError(
          result?.error === "invalid"
            ? "ملف غير صالح أو أكبر من 5 ميجابايت"
            : result?.error
              ? `تعذر رفع الصورة: ${result.error}`
              : "تعذر رفع الصورة",
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "تعذر رفع الصورة";
      setError(`تعذر رفع الصورة: ${message}`);
    } finally {
      setBusy(false);
    }
  }

  const url = stageImageUrl(value);

  return (
    <div className="grid gap-1">
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => handle(event.target.files?.[0])}
      />
      {busy && <p className="text-xs text-muted-foreground">جارٍ الرفع...</p>}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {url && (
        <img src={url} alt="معاينة صورة المرحلة" className="size-16 rounded-md border object-cover" />
      )}
    </div>
  );
}

function EditItemDialog({
  kind,
  item,
}: {
  kind: Kind;
  item: Item;
}) {
  const [open, setOpen] = useState(false);
  const [imagePath, setImagePath] = useState(item.image_path ?? "");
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
          <DialogTitle>تعديل العنصر</DialogTitle>
          <DialogDescription>عدّل الاسم ثم احفظ.</DialogDescription>
        </DialogHeader>
        <form action={saveStructureItem} className="grid gap-3">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="image_path" value={imagePath} />
          <label className="grid gap-1 text-sm font-semibold">
            الاسم
            <input className="field" name="name" defaultValue={item.name} required minLength={2} maxLength={80} />
          </label>
          {kind === "stages" && (
            <label className="grid gap-1 text-sm font-semibold">
              صورة المرحلة
              <ImageField value={imagePath} onChange={setImagePath} />
            </label>
          )}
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
  const [imagePath, setImagePath] = useState("");
  const stageName = (id?: string | null) =>
    stages.find((stage) => stage.id === id)?.name ?? "";

  return (
    <div className="space-y-4">
      <form action={saveStructureItem} className="soft-card flex flex-wrap items-end gap-2 p-4">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="image_path" value={imagePath} />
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
        {kind === "stages" && (
          <label className="grid gap-1 text-sm font-semibold">
            صورة المرحلة
            <ImageField value={imagePath} onChange={setImagePath} />
          </label>
        )}
        <Button type="submit">إضافة</Button>
      </form>

      {items.length ? (
        <ul className="divide-y rounded-lg border bg-white">
          {items.map((item) => {
            const url = stageImageUrl(item.image_path);
            return (
              <li key={item.id} className="flex min-w-0 items-center justify-between gap-3 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  {url && (
                    <img src={url} alt="" className="size-11 shrink-0 rounded-md border object-cover" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.name}</p>
                    {kind === "grades" && item.stage_id && (
                      <p className="text-xs text-muted-foreground">{stageName(item.stage_id)}</p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <EditItemDialog kind={kind} item={item} />
                  <DeleteItemDialog kind={kind} item={item} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted-foreground">لا توجد عناصر بعد.</p>
      )}
    </div>
  );
}