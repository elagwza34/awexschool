"use client";

import { useEffect, useState } from "react";

type AssignmentNoticeProps = { message?: string };

export function AssignmentNotice({ message }: AssignmentNoticeProps) {
  const [visible, setVisible] = useState(Boolean(message));

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setVisible(false), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  if (!visible || !message) return null;
  const saved = message === "saved";
  return (
    <p
      role="status"
      className={`soft-card p-4 text-sm ${saved ? "text-green-700 bg-green-50 border-green-200" : "text-red-700 bg-red-50 border-red-200"}`}
    >
      {saved ? "تم الحفظ." : message === "has-submissions" ? "لا يمكن حذف واجب له تسليمات. يمكنك أرشفته."
        : message === "not_found" ? "الواجب لم يعد متاحًا. حدّث الصفحة." : "تعذّر الحفظ. راجع البيانات والصلاحية."}
    </p>
  );
}
