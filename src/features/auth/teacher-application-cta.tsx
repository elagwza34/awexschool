import Link from "next/link";
import { Button } from "@/shared/components/ui/button";

export function TeacherApplicationCta() {
  return <section className="mt-5 grid gap-3 rounded-xl border border-primary/25 bg-accent p-4">
    <h2 className="font-bold text-primary">هل أنت مدرس؟</h2>
    <p className="text-sm leading-7">انضم إلى فريق المدرسين في LiveSchool وقدّم طلبك الآن.</p>
    <Button asChild className="min-h-11 justify-self-start">
      <Link href="/teachers/apply">سجّل الآن</Link>
    </Button>
  </section>;
}
