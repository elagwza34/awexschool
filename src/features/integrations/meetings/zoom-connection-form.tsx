"use client";

import { useActionState } from "react";
import { verifyZoomConnection } from "./zoom-connection";
import { AuthSubmit } from "@/features/auth/form-controls";

export function ZoomConnectionForm() {
  const [message, action] = useActionState(verifyZoomConnection, "");
  return <form action={action} className="space-y-2">
    <AuthSubmit pending="جارٍ التحقق…">اختبار اتصال Zoom</AuthSubmit>
    {message && <p role="status">{message}</p>}
  </form>;
}
