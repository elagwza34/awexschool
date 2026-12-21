type Selection = string | string[] | undefined;

export function chooseFamily(allowed: string[], student: Selection, child: Selection) {
  if (student !== undefined && (child !== undefined || Array.isArray(student))) return [];
  const requested = student ?? child;
  if (requested === undefined) return allowed;
  const ids = Array.isArray(requested) ? requested : [requested];
  if (new Set(ids).size !== ids.length || ids.some(id => !allowed.includes(id))) return [];
  return ids;
}

type Event = { start: string; end: string; cancelled: boolean; children: string[] };

export function familyOverlap(events: Event[]) {
  const active = events.filter(event => !event.cancelled && event.children.length);
  return active.some((event,i) => event.children.length > 1 || active.slice(i+1).some(other =>
    event.children[0] !== other.children[0] &&
    Date.parse(event.start) < Date.parse(other.end) && Date.parse(other.start) < Date.parse(event.end)
  ));
}
