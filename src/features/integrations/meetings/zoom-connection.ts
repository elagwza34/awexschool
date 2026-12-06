"use server";

import { getAccount } from "@/lib/supabase/server";
import { readMeetingProviderConfig } from "./provider-config";

export async function verifyZoomConnection() {
  const actor = await getAccount();
  if (!actor?.roles.includes("admin")) return "اختبار الاتصال متاح للإدارة فقط.";
  const { zoom } = readMeetingProviderConfig();
  if (!zoom) return "بيانات اتصال Zoom غير مكتملة.";
  try {
    const tokenUrl = new URL("https://zoom.us/oauth/token");
    const response = await fetch(tokenUrl, {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: "Basic " + Buffer.from(zoom.clientId + ":" + zoom.secret).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ grant_type: "account_credentials", account_id: zoom.accountId }),
    });
    if (!response.ok) return "رفض Zoom بيانات الاتصال أو صلاحيات التطبيق.";
    const result = await response.json();
    if (typeof result.access_token !== "string" || !result.access_token) return "لم يُصدر Zoom رمز اتصال.";
    const account = await fetch("https://api.zoom.us/v2/users/me", {
      headers: { Authorization: "Bearer " + result.access_token },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!account.ok) return "تعذر التحقق من الحساب. راجع نطاق صلاحية قراءة المستخدم في Zoom.";
    const profile = await account.json();
    if (typeof profile.id !== "string" || !profile.id) return "لم يُرجع Zoom حسابًا صالحًا للتحقق.";
    return "تم التحقق من حساب Zoom في " + new Intl.DateTimeFormat("ar-EG", {
      timeZone: "Africa/Cairo", dateStyle: "short", timeStyle: "short",
    }).format(new Date());
  } catch {
    return "تعذر الاتصال بـ Zoom. حاول مرة أخرى.";
  }
}
