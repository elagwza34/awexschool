export const socialChannels = [
  { id: "whatsapp", label: "واتساب", hosts: ["wa.me", "whatsapp.com"] },
  { id: "facebook", label: "فيسبوك", hosts: ["facebook.com", "fb.com"] },
  { id: "instagram", label: "إنستجرام", hosts: ["instagram.com"] },
  { id: "youtube", label: "يوتيوب", hosts: ["youtube.com", "youtu.be"] },
  { id: "tiktok", label: "تيك توك", hosts: ["tiktok.com"] },
] as const;

export type SocialLinksConfig = Partial<Record<(typeof socialChannels)[number]["id"], string>>;

export function validSocialUrl(id: keyof SocialLinksConfig, value: unknown) {
  if (typeof value !== "string" || value.length > 2048 || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  const hosts = socialChannels.find((channel) => channel.id === id)?.hosts;
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !hosts?.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) return undefined;
  return url.href;
}
