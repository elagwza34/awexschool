import {IdentityRequests} from "./intake-panels";
import Link from "next/link";
import { CheckCircle2, ClipboardList, Search } from "lucide-react";
import { signOut } from "@/features/auth/account-actions";
import { Button } from "@/shared/components/ui/button";

export function ApplicantDashboard() {
  return <main id="main-content" tabIndex={-1} className="container-shell max-w-3xl space-y-6 pb-12 pt-28">
    <header className="space-y-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-primary">
        <CheckCircle2 aria-hidden="true" size={18} /> تم تأكيد بريدك الإلكتروني
      </p>
      <h1 className="text-3xl font-bold">لوحة المدرّس المتقدّم</h1>
      <p className="text-muted-foreground">بعد اعتماد حسابك من الإدارة، هتظهر هنا أدوات التدريس وإدارة الحصص.</p>
    </header>
    <IdentityRequests/>
    <nav aria-label="طلبات التدريس" className="grid gap-4 sm:grid-cols-2">
      <Link className="soft-card grid gap-3 p-5 hover:border-primary" href="/teachers/apply">
        <ClipboardList aria-hidden="true" className="text-primary" />
        <span className="text-lg font-bold">استكمال طلب التدريس</span>
        <span className="text-sm text-muted-foreground">أضف بياناتك وحدّد المادة والصفوف اللي بتدرّسها.</span>
      </Link>
      <Link className="soft-card grid gap-3 p-5 hover:border-primary" href="/teachers/track">
        <Search aria-hidden="true" className="text-primary" />
        <span className="text-lg font-bold">متابعة طلب سابق</span>
        <span className="text-sm text-muted-foreground">استخدم رقم المتابعة لمعرفة حالة طلبك.</span>
      </Link>
    </nav>
    <form action={signOut}><Button variant="outline">تسجيل الخروج</Button></form>
  </main>;
}
