export function paymentReference(raw: string) {
  const normalized = raw.replace(/\s/g, "").toUpperCase();
  return /^[A-Z0-9._/-]{2,100}$/.test(normalized) ? normalized : null;
}

// Storage accepts exactly one immutable receipt path per order.
export async function sameReceipt(file: Blob, existing: Blob | null) {
  if (!existing || !file.size || existing.size !== file.size || file.size > 262144) return false;
  const [local, stored] = await Promise.all([file.arrayBuffer(), existing.arrayBuffer()]);
  const bytes = new Uint8Array(stored);
  return new Uint8Array(local).every((value, index) => value === bytes[index]);
}
