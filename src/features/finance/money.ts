export function egpMinor(value: string | number | bigint) {
  const amount = BigInt(value);
  const zero = BigInt(0);
  const hundred = BigInt(100);
  const absolute = amount < zero ? -amount : amount;
  return (amount < zero ? "-" : "") + (absolute / hundred).toString() + "." +
    String(absolute % hundred).padStart(2, "0") + " EGP";
}
