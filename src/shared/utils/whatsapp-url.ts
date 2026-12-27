export function whatsappUrl(phone: string): string | null {
  const compact = phone
    .trim()
    .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .replace(/[\s().-]/g, "");
  if (!/^\+?\d+$/.test(compact)) return null;

  // Egyptian mobile numbers may be stored with or without the local trunk prefix.
  let digits = compact.replace(/^(?:\+|00)/, "");
  if (/^0?1[0125]\d{8}$/.test(compact)) {
    digits = "20" + compact.replace(/^0/, "");
  } else if (/^2001[0125]\d{8}$/.test(digits)) {
    digits = "20" + digits.slice(3);
  }
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  return "https://wa.me/" + digits;
}
