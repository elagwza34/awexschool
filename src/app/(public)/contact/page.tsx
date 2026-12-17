import { PageIntro } from "@/shared/components/shared";
import { getSocialLinks } from "@/lib/supabase/server";
import { SocialLinks } from "@/shared/components/layout/social-links";

export const metadata = { title: "تواصل معنا" };

export default async function ContactPage() {
  return <div className="container-shell py-8">
    <PageIntro title="تواصل معنا" description="تواصل مع فريق LiveSchool عبر قنواتنا الرسمية." />
    <SocialLinks showLabels links={await getSocialLinks()} />
  </div>;
}
