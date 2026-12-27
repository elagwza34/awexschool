import { whatsappUrl } from "../utils/whatsapp-url";

export function WhatsAppPhone({ phone }: { phone: string }) {
  const href = whatsappUrl(phone);
  if (!href) return <bdi dir="ltr">{phone || "—"}</bdi>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      dir="ltr"
      aria-label={"مراسلة عبر واتساب " + phone}
      title="مراسلة عبر واتساب"
      className="inline-flex min-h-8 max-w-full items-center gap-1 rounded text-emerald-800 underline decoration-emerald-600/50 underline-offset-4 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <bdi className="min-w-0 break-words tabular-nums">{phone}</bdi>
      <WhatsAppIcon />
    </a>
  );
}

export const WhatsAppIcon = () => (
  <svg aria-hidden="true" className="size-4 shrink-0" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2a10 10 0 0 0-8.7 15L2 22l5.1-1.3A10 10 0 1 0 12 2Zm0 1.8a8.2 8.2 0 1 1-4.6 15l-2.9.8.8-2.8A8.2 8.2 0 0 1 12 3.8ZM8.4 7.5c-.5 0-1.4.6-1.4 1.8 0 2.3 2.6 5.4 5.7 6.6 1.5.6 2.6.3 3.3-.2.5-.4.7-1.3.6-1.5-.1-.2-2-1.2-2.4-1.3-.3-.1-.4 0-.6.3l-.7.8c-.2.2-.4.1-.6 0-1.3-.6-2.3-1.5-3-2.8-.1-.2 0-.3.1-.4l.6-.7c.1-.2.1-.4 0-.6L9.2 8c-.2-.4-.4-.5-.8-.5Z" />
  </svg>
);
