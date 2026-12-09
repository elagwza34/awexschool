"use client";

import { useState } from "react";
import { cairoSessionInput } from "./session-time";
import { SessionEditor } from "./session-editor";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui/dialog";
import { Button } from "@/shared/components/ui/button";

export type GroupOption = { id: string; name: string; teacherId: string; teacherName: string };
export type SessionRow = {
  id: string;
  title: string;
  groupId: string;
  groupName: string;
  teacherId: string;
  teacherName: string;
  starts_at: string;
  ends_at: string;
};

export function SessionManagementView({
  groups,
  sessions,
}: {
  groups: GroupOption[];
  sessions: SessionRow[];
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SessionRow | null>(null);

  return (
    <section className="space-y-4" dir="rtl">
      <div className="flex flex-wrap items-center justify-start gap-3">
        <h1 className="text-2xl font-bold">إدارة الحصص</h1>
        <Button onClick={() => { setEditing(null); setOpen(true); }}>
          إنشاء حصة
        </Button>
      </div>

      {groups.length === 0 ? (
        <p className="soft-card p-5 text-muted-foreground">أنشئ مجموعة نشطة أولًا.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse border border-border">
            <thead>
              <tr className="border-b bg-muted/50 text-[11px] text-muted-foreground uppercase tracking-wider">
                <th className="text-right p-3">المجموعة</th>
                <th className="text-right p-3">المدرس</th>
                <th className="text-right p-3">العنوان</th>
                <th className="text-right p-3">التاريخ (القاهرة)</th>
                <th className="text-right p-3">الوقت</th>
                <th className="text-right p-3">المدة</th>
                <th className="text-center p-3">الإجراء</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((item) => {
                const group = groups.find((g) => g.id === item.groupId);
                const starts = new Date(item.starts_at);
                const ends = new Date(item.ends_at);
                const dateLabel = starts.toLocaleDateString("ar-EG", {
                  weekday: "long", year: "numeric", month: "long", day: "numeric",
                });
                const timeLabel = `${starts.toLocaleTimeString("ar-EG", {
                  hour: "2-digit", minute: "2-digit", hour12: true,
                })} — ${ends.toLocaleTimeString("ar-EG", {
                  hour: "2-digit", minute: "2-digit", hour12: true,
                })}`;
                const duration = Math.round((ends.getTime() - starts.getTime()) / 60000);
                return (
                  <tr key={item.id} className="border-b border-border hover:bg-muted/50 group">
                    <td className="p-3">{group?.name ?? "غير محدد"}</td>
                    <td className="p-3">{group?.teacherName ?? item.teacherName}</td>
                    <td className="p-3 font-medium">{item.title}</td>
                    <td className="p-3">{dateLabel}</td>
                    <td className="p-3">{timeLabel}</td>
                    <td className="p-3">{duration} دقيقة</td>
                    <td className="text-center p-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setEditing(item); setOpen(true); }}
                      >
                        تعديل
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="max-w-xl">
          <DialogHeader className="text-start">
            <DialogTitle>{editing ? "تعديل الحصة" : "إنشاء حصة جديدة"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "عدّل بيانات الحصة وحدّث الموعد والمجموعة والمدرس."
                : "أضف حصة جديدة واختر المجموعة والمدرس والموعد والمدة."}
            </DialogDescription>
          </DialogHeader>
          <SessionEditor
            groups={groups}
            item={editing
              ? {
                  id: editing.id,
                  title: editing.title,
                  groupId: editing.groupId,
                  starts: cairoSessionInput(new Date(editing.starts_at)),
                  duration: Math.round(
                    (new Date(editing.ends_at).getTime() -
                      new Date(editing.starts_at).getTime()) /
                      60000,
                  ),
                }
              : undefined}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}
