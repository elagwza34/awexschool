"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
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
import { createUser } from "@/features/auth/admin-user-actions";

const roles = [
  { value: "student", label: "طالب" },
  { value: "teacher", label: "مدرّس" },
  { value: "parent", label: "ولي أمر" },
  { value: "admin", label: "مشرف" },
];

export function AddUserDialog({ defaultRole = "student" }: { defaultRole?: string }) {
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState(defaultRole);

  return (
    <Dialog open={open} onOpenChange={(value) => { setOpen(value); if (value) setRole(defaultRole); }}>
      <DialogTrigger asChild>
        <Button type="button">
          <UserPlus aria-hidden="true" />
          إضافة مستخدم
        </Button>
      </DialogTrigger>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>إضافة مستخدم جديد</DialogTitle>
          <DialogDescription>
            أنشئ حسابًا جديدًا وحدّد دوره. سيُفعّل الحساب فورًا ويمكنه الدخول.
          </DialogDescription>
        </DialogHeader>
        <form action={createUser} className="grid gap-3">
          <label className="grid gap-1 text-sm font-semibold">
            الدور
            <select
              name="role"
              className="field"
              value={role}
              onChange={(event) => setRole(event.target.value)}
            >
              {roles.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            الاسم
            <input className="field" name="name" required minLength={2} maxLength={100} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            البريد الإلكتروني
            <input className="field" name="email" type="email" dir="ltr" required maxLength={254} />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            كلمة المرور (12 حرفًا على الأقل)
            <input className="field" name="password" type="password" dir="ltr" required minLength={12} />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit">إنشاء الحساب</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}