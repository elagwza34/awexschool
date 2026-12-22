import { Mail, Phone } from "lucide-react";
import { contactEmail, contactPhones } from "./public-contact";

export function ContactLinks({ compact = false }: { compact?: boolean }) {
  const linkStyle = compact
    ? "flex min-h-11 items-center gap-2 text-sm text-white hover:underline"
    : "soft-card flex min-h-14 items-center gap-3 px-5 py-4 font-semibold text-primary hover:underline";
  return (
    <address className={compact ? "mt-2 not-italic" : "my-6 grid gap-3 not-italic md:grid-cols-3"}>
      {contactPhones.map((phone) => (
        <a key={phone} href={"tel:+2" + phone} className={linkStyle}>
          <Phone aria-hidden="true" className="size-4 shrink-0" />
          <bdi dir="ltr">{phone}</bdi>
        </a>
      ))}
      <a href={"mailto:" + contactEmail} className={linkStyle}>
        <Mail aria-hidden="true" className="size-4 shrink-0" />
        <bdi dir="ltr">{contactEmail}</bdi>
      </a>
    </address>
  );
}
