import type { Resource, Filters } from "./types";
import { matchesEvidence } from "./match-evidence";
import {
  meetingTimeBounds,
  matchingStartTime,
  localDate,
  hasMeetingTimeFilter,
  type MeetingTimeFilters,
} from "./meeting-time";
export function miles(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const rad = Math.PI / 180;
  const x =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 3958.7613 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
function wallParts(d: Date, tz: string) {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const v = (t: string) => Number(p.find((x) => x.type === t)?.value);
  return {
    year: v("year"),
    month: v("month"),
    day: v("day"),
    hour: v("hour"),
    minute: v("minute"),
  };
}
export function nextMeeting(
  r: Resource,
  now = new Date(),
  criteria: Partial<MeetingTimeFilters> = {},
): Date | null {
  if (!r.meeting) return null;
  const bounds = meetingTimeBounds(criteria, now);
  if (bounds.end && bounds.end <= bounds.start) return null;
  const m = r.meeting,
    p = wallParts(bounds.start, m.timezone);
  const [hour, minute] = m.time.split(":").map(Number);
  for (let n = 0; n < 35; n++) {
    const day = new Date(Date.UTC(p.year, p.month - 1, p.day + n));
    const localDate = day.toISOString().slice(0, 10);
    if (
      (m.startsOn && localDate < m.startsOn) ||
      (m.endsOn && localDate > m.endsOn)
    )
      continue;
    if (!m.days.includes(day.getUTCDay())) continue;
    if (criteria.day && Number(criteria.day) !== day.getUTCDay()) continue;
    if (
      m.exceptions?.some(
        (x) => x.cancelled && x.date === day.toISOString().slice(0, 10),
      )
    )
      continue;
    const target = Date.UTC(
      day.getUTCFullYear(),
      day.getUTCMonth(),
      day.getUTCDate(),
      hour,
      minute,
    );
    let t = target;
    for (let i = 0; i < 3; i++) {
      const w = wallParts(new Date(t), m.timezone);
      t += target - Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute);
    }
    const candidate = new Date(t);
    if (bounds.end && candidate >= bounds.end) return null;
    const check = wallParts(candidate, m.timezone);
    if (check.hour !== hour || check.minute !== minute) continue;
    if (
      t >= bounds.start.getTime() &&
      (!bounds.end || t < bounds.end.getTime()) &&
      matchingStartTime(candidate, criteria)
    )
      return candidate;
  }
  return null;
}
export function filterResources(
  resources: Resource[],
  f: Filters,
  saved: string[] = [],
  now = new Date(),
) {
  const words = f.query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const timeFiltered = hasMeetingTimeFilter(f);
  const orderByMeeting =
    timeFiltered || f.category === "meetings" || f.format === "online";
  const nextStarts = new Map<Resource, number>();
  function nextStart(resource: Resource) {
    const cached = nextStarts.get(resource);
    if (cached !== undefined) return cached;
    const start = nextMeeting(resource, now, f)?.getTime() ?? Infinity;
    nextStarts.set(resource, start);
    return start;
  }
  return resources
    .filter((r) => {
      if (
        r.meeting?.endsOn &&
        r.meeting.endsOn < localDate(now, r.meeting.timezone)
      )
        return false;
      if (
        f.state &&
        r.state !== f.state &&
        !(
          r.state === "US" &&
          r.kind === "meeting" &&
          r.formats.includes("online") &&
          !r.formats.includes("hybrid")
        )
      )
        return false;
      if (
        f.category !== "all" &&
        !r.categories.includes(f.category as Resource["categories"][number])
      )
        return false;
      if (f.fellowship && r.fellowship !== f.fellowship) return false;
      if (
        f.countyFips &&
        r.countyFips !== f.countyFips &&
        !(
          r.kind === "meeting" &&
          r.formats.includes("online") &&
          !r.formats.includes("hybrid")
        )
      )
        return false;
      if (
        f.city &&
        r.city.trim().toLowerCase() !== f.city.trim().toLowerCase() &&
        !(
          r.kind === "meeting" &&
          r.formats.includes("online") &&
          !r.formats.includes("hybrid")
        )
      )
        return false;
      if (!matchesEvidence(r, f)) return false;
      if (f.service && !r.services.includes(f.service)) return false;
      if (f.population && !r.populations.includes(f.population)) return false;
      if (f.savedOnly && !saved.includes(r.id)) return false;
      if (
        f.day !== "" &&
        (!r.meeting || !r.meeting.days.includes(Number(f.day)))
      )
        return false;
      const online =
        r.kind === "meeting" &&
        r.formats.includes("online") &&
        !r.formats.includes("hybrid");
      if (f.bounds && !online) {
        if (r.lat === null || r.lng === null) return false;
        const [w, s, e, n] = f.bounds;
        if (r.lng < w || r.lng > e || r.lat < s || r.lat > n) return false;
      }
      if (f.center && !online) {
        if (
          r.lat === null ||
          r.lng === null ||
          miles(f.center, { lat: r.lat, lng: r.lng }) > f.radius
        )
          return false;
      }
      const hay = [
        r.name,
        r.city,
        r.address,
        r.description,
        r.fellowship,
        ...r.services,
        ...r.languages,
        ...r.populations,
        ...r.payment,
        ...r.insurance.map((i) => i.name + " " + i.plan),
      ]
        .join(" ")
        .toLowerCase();
      return (
        words.every((w) => hay.includes(w)) &&
        (!timeFiltered || Number.isFinite(nextStart(r)))
      );
    })
    .sort((a, b) => {
      if (f.prioritizeRecovery !== false) {
        const tier =
          Number(a.sourceName.startsWith("NPPES")) -
          Number(b.sourceName.startsWith("NPPES"));
        if (tier) return tier;
      }
      if (orderByMeeting) {
        return (
          nextStart(a) - nextStart(b) ||
          a.name.localeCompare(b.name) ||
          a.id.localeCompare(b.id)
        );
      }
      if (f.center) {
        const distance = (r: Resource) =>
          r.lat !== null && r.lng !== null
            ? miles(f.center!, { lat: r.lat, lng: r.lng })
            : Infinity;
        return (
          distance(a) - distance(b) ||
          a.name.localeCompare(b.name) ||
          a.id.localeCompare(b.id)
        );
      }
      return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
    });
}
export const defaultFilters: Filters = {
  countyFips: "",
  city: "",
  prioritizeRecovery: true,
  state: "",
  query: "",
  category: "all",
  format: "",
  fellowship: "",
  payment: "",
  service: "",
  language: "",
  accessibility: false,
  population: "",
  day: "",
  soon: false,
  meetingWindow: "",
  meetingDate: "",
  startAfter: "",
  startBefore: "",
  timeZone: "America/New_York",
  radius: 25,
  center: null,
  bounds: null,
  savedOnly: false,
};
