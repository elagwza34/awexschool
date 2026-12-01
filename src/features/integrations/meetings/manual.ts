export function manualMeetingUrl(value: string) {
  const input = value.trim();
  if (input.length > 500) return null;
  if (/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/.test(input)) return input;
  if (/^https:\/\/(?:[a-z0-9-]+\.)?zoom\.us\/j\/[0-9]{9,11}(?:\?pwd=[A-Za-z0-9_-]{1,128})?$/.test(input)) return input;
  return null;
}
