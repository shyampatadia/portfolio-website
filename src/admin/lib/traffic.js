// Everything the Overview and Visitors screens say about people is worked out here, in the
// browser's own time zone, from one list the backend sends (GET /analytics/people). Changing the
// range asks the server for nothing.
import { useCallback, useEffect, useRef } from "react";

import { getPeople } from "@/admin/lib/api";
import { useAsync } from "@/admin/lib/useAdmin";

export const RANGES = [
  { value: "30", label: "30 days", words: "30 days" },
  { value: "90", label: "90 days", words: "90 days" },
  { value: "12m", label: "12 months", words: "12 months" },
  { value: "all", label: "All time", words: null },
];
const DAY = 86400000;
const startOfDay = (time) => new Date(time).setHours(0, 0, 0, 0);
// Days are added on the calendar, so a clock change never shifts one
const addDays = (time, n) => { const d = new Date(time); d.setDate(d.getDate() + n); return d.getTime(); };
const dayName = (time) => new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function prepare(data) {
  const people = data.people.map((person) => ({
    ...person,
    visits: person.visits.map((visit) => ({ ...visit, time: new Date(visit.at).getTime() })),
  }));
  return { ...data, people, readAt: Date.now(), first: Math.min(...people.map((person) => person.visits[0].time)) };
}

function bucketsFor(range, first, now) {
  const today = startOfDay(now);
  if (range === "30") {
    return Array.from({ length: 30 }, (_, i) => {
      const from = addDays(today, i - 29);
      return { from, to: addDays(from, 1), label: dayName(from), short: dayName(from) };
    });
  }
  if (range === "90") {
    // 13 weeks, the last one ending today; the first is cut to keep it at exactly 90 days
    return Array.from({ length: 13 }, (_, i) => {
      const to = addDays(today, 1 - (12 - i) * 7);
      const from = i ? addDays(to, -7) : addDays(today, -89);
      return { from, to, label: `${dayName(from)} to ${dayName(addDays(to, -1))}`, short: dayName(from) };
    });
  }
  const end = new Date(now);
  const begin = new Date(range === "all" && Number.isFinite(first) ? first : now);
  const months = range === "all" ? (end.getFullYear() - begin.getFullYear()) * 12 + end.getMonth() - begin.getMonth() + 1 : 12;
  return Array.from({ length: months }, (_, i) => {
    const from = new Date(end.getFullYear(), end.getMonth() - months + 1 + i, 1);
    const to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
    return {
      from: from.getTime(), to: to.getTime(),
      label: from.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      short: from.toLocaleDateString("en-US", { month: "short" }),
    };
  });
}

const within = (from, to) => (visit) => visit.time >= from && visit.time < to;
const count = (labels) => {
  const seen = new Map();
  labels.forEach((label) => seen.set(label, (seen.get(label) || 0) + 1));
  return [...seen].map(([label, n]) => ({ label, count: n })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
};
const peopleBetween = (people, from, to) => people
  .map((person) => ({ ...person, inRange: person.visits.filter(within(from, to)) }))
  .filter((person) => person.inRange.length);

export const sourceOf = (visits) => visits.find((visit) => visit.source)?.source || "Direct or unknown";
export const placeOf = (person) => [person.city, person.country].filter(Boolean).join(", ") || "Unknown place";
export const daysSeen = (visits) => new Set(visits.map((visit) => startOfDay(visit.time))).size;

export function summarize(data, range, now = Date.now()) {
  const buckets = bucketsFor(range, data.first, now);
  const from = buckets[0].from, to = buckets[buckets.length - 1].to;
  const people = peopleBetween(data.people, from, to);
  const visits = people.flatMap((person) => person.inRange);
  const opens = data.resume.filter((open) => { const t = new Date(open.at).getTime(); return t >= from && t < to; });
  const who = (list) => new Set(list.map((open) => open.person)).size;

  // Only compared when tracking was already running for the whole period before
  const span = Math.round((startOfDay(now) - from) / DAY) + 1;
  const before = range !== "all" && addDays(from, -span) >= startOfDay(data.first)
    ? peopleBetween(data.people, addDays(from, -span), from).length : null;

  const readers = people.filter((person) => person.inRange.some((visit) => visit.sections.length));
  const times = Array.from({ length: 7 }, () => Array(8).fill(0));
  visits.forEach((visit) => { const d = new Date(visit.time); times[(d.getDay() + 6) % 7][Math.floor(d.getHours() / 3)] += 1; });

  return {
    visitors: people.length,
    before,
    visits: visits.length,
    cameBack: people.filter((person) => daysSeen(person.visits.filter((visit) => visit.time < to)) > 1).length,
    resume: who(opens),
    downloads: who(opens.filter((open) => open.action === "download")),
    postReaders: people.filter((person) => person.inRange.some((visit) => visit.posts.length)).length,
    columns: buckets.map((bucket) => {
      const here = people.filter((person) => person.inRange.some(within(bucket.from, bucket.to)));
      const fresh = here.filter((person) => person.visits[0].time >= bucket.from).length;
      return { ...bucket, fresh, back: here.length - fresh };
    }),
    sources: count(people.map((person) => sourceOf(person.inRange))),
    countries: count(people.map((person) => person.country || "Unknown")),
    cities: count(people.filter((person) => person.city).map((person) => person.city)),
    devices: count(people.map((person) => person.device_type || "unknown")),
    browsers: count(people.map((person) => person.browser || "Unknown")),
    sections: count(readers.flatMap((person) => [...new Set(person.inRange.flatMap((visit) => visit.sections))])),
    readers: readers.length,
    posts: count(people.flatMap((person) => [...new Set(person.inRange.flatMap((visit) => visit.posts))])),
    times,
  };
}

// The last list read, so moving between screens shows it at once while a new one loads.
let last = null;
export const forgetTraffic = () => { last = null; };

export function useTraffic() {
  const fresh = useRef(false);
  const load = useCallback(async (signal) => {
    const force = fresh.current;
    fresh.current = false;
    last = prepare(await getPeople(force, signal));
    return last;
  }, []);
  const state = useAsync(load, [], last);
  const { reload } = state;
  const refresh = useCallback(() => { fresh.current = true; reload(); }, [reload]);
  useEffect(() => {
    const onShow = () => { if (document.visibilityState === "visible" && last && Date.now() - last.readAt > 60000) reload(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [reload]);
  return { ...state, refresh };
}
