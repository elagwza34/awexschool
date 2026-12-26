"use client";

import {AdminRecords} from "./admin-records";
import {listWindow} from "./admin-list-query";
import {useSearchParams} from "next/navigation";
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
import NextImage from "next/image";
import { stageImageUrl } from "@/features/catalog/stage-image";
import { saveStructureItem, deleteStructureItem, uploadStageImage } from "@/features/structure/structure-actions";

import { SubjectFields, type GradeChoice } from "./subject-fields";
import { schoolYear, systems, type SubjectDetails } from "@/features/structure/subject-catalog";

type Kind = "stages" | "grades" | "subjects";
type Item = SubjectDetails & { id: string; name: string; stage_id?: string | null; image_path?: string | null };
type Stage = { id: string; name: string };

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
        <NextImage unoptimized width={64} height={64} src={url} alt="معاينة الصورة" className="size-16 rounded-md border object-cover" />
      )}
    </div>
  );
}

function EditItemDialog({
  kind,
  item, grades,
}: {
  grades: GradeChoice[];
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
      <DialogContent size="lg" dir="rtl" className="max-h-[90dvh] overflow-y-auto">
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
        {(kind === "stages" || kind === "grades" || kind === "subjects") && (
            <label className="grid gap-1 text-sm font-semibold">
              الصورة
              <ImageField value={imagePath} onChange={setImagePath} />
            </label>
          )}
          {kind==="subjects" && <SubjectFields item={item} grades={grades}/>}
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
  items,total,
  stages, grades=[],
}: {
  grades?: GradeChoice[];
  kind: Kind;
  items: Item[]; total?:number|null;
  stages: Stage[];
}) {
  const [imagePath, setImagePath] = useState("");
  const query=Object.fromEntries(useSearchParams());
  const {term,start,end,ascending}=listWindow(query);
  const {grade,level,system}=query;
  const visible=kind!=="subjects"?items:items.filter(item=>
    [item.name,item.name_en,item.subject_code].some(v=>v?.toLowerCase().includes(term.trim().toLowerCase())) &&
    ((!grade&&!level&&!system)||item.grade_subjects?.some(l=>l.academic_year===schoolYear &&
      (!system||l.school_system===system)&&(!grade||l.grade_id===grade)&&
      (!level||grades.some(g=>g.id===l.grade_id&&g.stage_id===level)))));
  if(kind==="subjects"&&query.sort==="name")visible.sort((a,b)=>a.name.localeCompare(b.name,"ar")*(ascending?1:-1));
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
        {(kind === "stages" || kind === "subjects") && (
          <label className="grid gap-1 text-sm font-semibold">
            الصورة
            <ImageField value={imagePath} onChange={setImagePath} />
          </label>
        )}
        {kind==="subjects" && <SubjectFields grades={grades}/>}
        <Button type="submit">إضافة</Button>
      </form>

      <AdminRecords label={kind==="subjects"?"المواد":kind==="grades"?"الصفوف":"المراحل"}
        search={kind==="subjects"?"اسم المادة أو الكود":"الاسم"} total={kind==="subjects"?visible.length:total}
        filters={kind==="subjects"?[
          {key:"level",reset:"grade",label:"كل المراحل",values:Object.fromEntries(stages.map(s=>[s.id,s.name]))},
          {key:"grade",label:"كل الصفوف",values:Object.fromEntries(grades.filter(g=>!level||g.stage_id===level).map(g=>[g.id,g.name]))},
          {key:"system",label:"كل الأنظمة",values:systems}]:[]}
        columns={[{label:"الاسم",sort:"name"},{label:"الصورة"},...(kind==="subjects"?["الكود","الحالة","التصنيف","الترتيب","اللغات"].map(label=>({label})):kind==="grades"?[{label:"المرحلة"}]:[])]}
        rows={(kind==="subjects"?visible.slice(start,end+1):visible).map(item=>{
          const url=stageImageUrl(item.image_path);
          return {id:item.id,title:item.name,cells:[item.name,url?<NextImage key="image" unoptimized width={44} height={44} src={url} alt="" className="size-10 rounded-md object-cover"/>:null,
            ...(kind==="subjects"?[item.subject_code,item.active?"مفعلة":"متوقفة",item.category==="extra"?"دورة إضافية":item.category==="custom"?"مخصصة":"مدرسية",item.position,item.languages?.join(" / ")]:[stageName(item.stage_id)])],
            actions:<><EditItemDialog key={item.catalog_revision} kind={kind} item={item} grades={grades}/>
            {kind!=="subjects"&&<DeleteItemDialog kind={kind} item={item}/>}</>};
        })}/>
    </div>
  );
}
