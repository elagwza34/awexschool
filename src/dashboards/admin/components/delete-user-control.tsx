"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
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
import { deleteUser } from "@/features/auth/admin-user-actions";

export function DeleteUserControl({
  userId,
  tab,
  name,
}: {
  userId: string;
  tab: string;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [typed, setTyped] = useState("");
  const confirmed = typed.trim() === name.trim() && name.trim().length > 0;

  const reset = (value: boolean) => {
    setOpen(value);
    if (!value) {
      setStep(1);
      setTyped("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 aria-hidden="true" />
          {tab === "teacher" ? "حذف المدرس" : "حذف"}
        </Button>
      </DialogTrigger>
      <DialogContent size="md" dir="rtl">
        <DialogHeader>
          <DialogTitle>حذف نهائي للمستخدم</DialogTitle>
          <DialogDescription>
            {step === 1
              ? `سيتم حذف حساب «${name}» نهائيًا. لا يمكن التراجع عن هذا الإجراء. قد تمنع السجلات المرتبطة حذف الحساب.`
              : `لتأكيد الحذف، اكتب اسم المستخدم «${name}» حرفيًا.`}
          </DialogDescription>
        </DialogHeader>
        {step === 1 ? (
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => reset(false)}>
              إلغاء
            </Button>
            <Button
              type="button"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => setStep(2)}
            >
              متابعة
            </Button>
          </DialogFooter>
        ) : (
          <form action={deleteUser} className="grid gap-3">
            <input type="hidden" name="userId" value={userId} />
            <input type="hidden" name="tab" value={tab} />
            <input type="hidden" name="confirmed" value="on" />
            <input type="hidden" name="confirmName" value="on" />
            <label className="grid gap-1 text-sm font-semibold">
              اسم المستخدم
              <input
                className="field"
                name="typedName"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                autoComplete="off"
                dir="rtl"
              />
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStep(1)}>
                رجوع
              </Button>
              <Button
                type="submit"
                disabled={!confirmed}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                تأكيد الحذف نهائيًا
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}