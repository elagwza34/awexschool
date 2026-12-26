"use client";

import { useState } from "react";
import { Power } from "lucide-react";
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
import { setAccountStatus } from "@/features/auth/admin-user-actions";

export function AccountStatusControl({
  userId,
  tab,
  name,
  status,
}: {
  userId: string;
  tab: string;
  name: string;
  status?: string;
}) {
  const [open, setOpen] = useState(false);
  const disabled = status === "disabled";
  const action = disabled ? "reactivate" : "deactivate";
  const label = disabled ? "تفعيل" : "تعطيل";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm">
          <Power aria-hidden="true" />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent size="sm" dir="rtl">
        <DialogHeader>
          <DialogTitle>{disabled ? "تفعيل المستخدم" : "تعطيل المستخدم"}</DialogTitle>
          <DialogDescription>
            {disabled
              ? `سيتم تفعيل «${name}» واستعادة قدرته على الدخول.`
              : `سيتم تعطيل ملف «${name}» وطلب حظر الدخول وفحص الجلسات مع الاحتفاظ بالسجلات.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            إلغاء
          </Button>
          {disabled && (
            <form action={setAccountStatus}>
              <input type="hidden" name="userId" value={userId} />
              <input type="hidden" name="tab" value={tab} />
              <input type="hidden" name="action" value="deactivate" />
              <Button type="submit" variant="outline">إعادة التحقق من التعطيل</Button>
            </form>
          )}
          <form action={setAccountStatus}>
            <input type="hidden" name="userId" value={userId} />
            <input type="hidden" name="tab" value={tab} />
            <input type="hidden" name="action" value={action} />
            <Button type="submit">{disabled ? "تأكيد التفعيل" : "تأكيد التعطيل"}</Button>
          </form>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
