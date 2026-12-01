import { redirect } from "next/navigation";
import { getAccount } from "@/lib/supabase/server";
import { readMeetingProviderConfig } from "@/features/integrations/meetings/provider-config";
import { ZoomConnectionForm } from "@/features/integrations/meetings/zoom-connection-form";

export const metadata = { title: "ربط Meet وZoom | لوحة الإدارة" };

export default async function AdminIntegrationsPage() {
  const account = await getAccount();
  if (!account?.roles.includes("owner")) redirect("/account?message=portal-denied");
  const { googleConfigured, zoom } = readMeetingProviderConfig();

  return (
    <main id="main-content" tabIndex={-1} className="dashboard-width space-y-5 pt-5 pb-10">
      <h1 className="text-2xl font-bold sm:text-3xl">ربط Meet وZoom</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="soft-card space-y-2 p-5">
          <h2 className="text-lg font-bold"><bdi>Google Meet</bdi></h2>
          <p>{googleConfigured ? "بيانات التطبيق موجودة. الربط التلقائي غير متاح حاليًا." : "بيانات التطبيق غير مهيأة."}</p>
          <p className="text-sm text-muted-foreground">يمكن إضافة رابط مشاركة يدوي من إدارة الحصص.</p>
        </section>
        <section className="soft-card space-y-2 p-5">
          <h2 className="text-lg font-bold"><bdi>Zoom</bdi></h2>
          <p>{zoom ? "بيانات التطبيق موجودة. شغّل الاختبار للتحقق من الحساب." : "بيانات التطبيق غير مهيأة."}</p>
          {zoom && <ZoomConnectionForm />}
        </section>
      </div>
    </main>
  );
}
