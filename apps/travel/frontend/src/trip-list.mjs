/** Pure helpers for the trips list: countdown cards, totals, past preview. */
import { daysText } from "./labels.mjs";

export { daysText };

export const PAST_PREVIEW = 4;

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDay(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** The browser's local calendar day as YYYY-MM-DD (never toISOString/UTC). */
export function localToday(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function dayOfTrip(startIso, endIso, todayIso) {
  const start = parseDay(startIso);
  const end = parseDay(endIso);
  const today = parseDay(todayIso);
  if (start == null || end == null || today == null) return { day: 1, of: 1 };
  const of = Math.max(Math.round((end - start) / DAY_MS) + 1, 1);
  const raw = Math.round((today - start) / DAY_MS) + 1;
  return { day: Math.min(Math.max(raw, 1), of), of };
}

export function countdownText(trip, todayIso) {
  if (!trip || trip.phase !== "in_progress") return null;
  const { day, of } = dayOfTrip(trip.start_date, trip.end_date, todayIso);
  if (of === 1) return "Today only";
  return `Day ${day} of ${of}`;
}

export function totals(trip) {
  const currencies = trip?.budget?.currencies ?? [];
  const result = [];
  for (const entry of currencies) {
    const cents = Number(entry?.total_cents);
    if (Number.isFinite(cents) && cents > 0) {
      result.push({ currency: entry.currency, cents });
    }
  }
  return result;
}

export function pastSlice(past, expanded, preview = PAST_PREVIEW) {
  const list = past ?? [];
  return expanded ? list : list.slice(0, preview);
}

/** Chronological past index, then the earliest preview unless the list is expanded. */
export function pastPreviewTrips(past, expanded, preview = PAST_PREVIEW) {
  return pastSlice(chronologicalTrips(past), expanded, preview);
}

export function isEmpty(home) {
  return !home?.in_progress?.length && !home?.upcoming?.length && !home?.past?.length;
}

const PLACE_LABEL = { city: "City", airport: "Airport", lodging: "Lodging" };

function coordinate(value, limit) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  if (!Number.isFinite(number) || Math.abs(number) > limit) return null;
  return number;
}

function named(value) {
  const text = String(value ?? "").trim();
  return text;
}

/**
 * Saved city, flight airport, and lodging names.
 * A trip title is not a place. Lodging and airports do not inherit city coordinates.
 */
export function cardPlaces(trip) {
  const places = [];
  const seen = new Set();
  const add = (kind, label, lat = null, lng = null) => {
    const name = named(label);
    if (!name) return;
    const key = `${kind}\0${name.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    places.push({
      kind,
      kindLabel: PLACE_LABEL[kind],
      label: name,
      lat,
      lng,
    });
  };
  for (const stay of trip?.stays ?? []) {
    const lat = coordinate(stay?.lat, 90);
    const lng = coordinate(stay?.lng, 180);
    const point = lat == null || lng == null ? { lat: null, lng: null } : { lat, lng };
    add("city", stay?.city, point.lat, point.lng);
    add("lodging", stay?.lodging_name);
  }
  for (const move of trip?.transports ?? []) {
    if (String(move?.mode || "") !== "flight") continue;
    add("airport", move?.depart_place);
    add("airport", move?.arrive_place);
  }
  return places;
}

export function cardStatus(trip) {
  if (trip?.phase === "in_progress") return "Away now";
  if (trip?.phase === "upcoming") return "Upcoming";
  if (trip?.phase === "past") return "Past";
  return "";
}

/** Server copy when the trip has one. Past trips open the saved record; they do not invent a place. */
export function cardNextAction(trip) {
  const given = named(trip?.next_action);
  if (given) return given;
  if (cardStatus(trip)) return "Open this trip";
  return "";
}

/** Saved stay coordinates only. Titles, airports, and lodging names are not points. */
export function routePoints(trip) {
  const points = [];
  const seen = new Set();
  for (const stay of trip?.stays ?? []) {
    const lat = coordinate(stay?.lat, 90);
    const lng = coordinate(stay?.lng, 180);
    const label = named(stay?.city);
    if (!label || lat == null || lng == null) continue;
    const key = `${lat}\0${lng}\0${label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    points.push({ label, lat, lng });
  }
  return points;
}

function samePlace(points) {
  if (points.length < 2) return true;
  return points.every(
    (point) => point.lat === points[0].lat && point.lng === points[0].lng,
  );
}

/**
 * Schematic route print from saved coordinates.
 * One point is a local crop. Two or more get labelled endpoints and straight
 * connections. Missing coordinates return null so the card typesets text.
 */
export function routePrint(trip, width = 160, height = 88) {
  const points = routePoints(trip);
  if (!points.length) return null;
  const pad = 22;
  if (points.length === 1 || samePlace(points)) {
    const point = points[0];
    return {
      kind: "crop",
      label: point.label,
      path: "",
      start: { ...point, x: width / 2, y: height / 2 },
      end: { ...point, x: width / 2, y: height / 2 },
      points: [{ ...point, x: width / 2, y: height / 2 }],
    };
  }
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const point of points) {
    minLat = Math.min(minLat, point.lat);
    maxLat = Math.max(maxLat, point.lat);
    minLng = Math.min(minLng, point.lng);
    maxLng = Math.max(maxLng, point.lng);
  }
  const latSpan = Math.max(maxLat - minLat, 0.01);
  const lngSpan = Math.max(maxLng - minLng, 0.01);
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const projected = points.map((point) => ({
    ...point,
    x: pad + ((point.lng - minLng) / lngSpan) * innerW,
    y: pad + ((maxLat - point.lat) / latSpan) * innerH,
  }));
  return {
    kind: "route",
    label: `${projected[0].label} to ${projected[projected.length - 1].label}`,
    path: projected
      .map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
      .join(" "),
    start: projected[0],
    end: projected[projected.length - 1],
    points: projected,
  };
}

export function leadTrip(home) {
  return home?.in_progress?.[0] || home?.upcoming?.[0] || null;
}

/** Date order for an index. Does not invent a place from the trip title. */
export function chronologicalTrips(trips) {
  return [...(trips ?? [])].sort((left, right) => {
    const start = String(left?.start_date || "").localeCompare(String(right?.start_date || ""));
    if (start) return start;
    return Number(left?.id || 0) - Number(right?.id || 0);
  });
}

/** Saved cities, otherwise other saved place names. Never the trip title. */
export function destinationText(trip) {
  const places = cardPlaces(trip);
  const cities = places.filter((place) => place.kind === "city").map((place) => place.label);
  if (cities.length) return cities.join(" → ");
  if (places.length) return places.map((place) => place.label).join(" · ");
  return "No destination saved.";
}

function stamp(date, time) {
  const day = String(date || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const clock = String(time || "").slice(0, 5);
  return `${day}T${/^\d{2}:\d{2}$/.test(clock) ? clock : "23:59"}`;
}

/** Next saved address or time. Does not invent a place from the trip title. */
export function nextStop(trip, nowMinute) {
  const now = String(nowMinute || "");
  const candidates = [];
  for (const stay of trip?.stays ?? []) {
    const address = named(stay?.lodging_address);
    const label = named(stay?.lodging_name) || named(stay?.city);
    if (!address && !label) continue;
    candidates.push({
      label,
      address,
      time: "",
      date: String(stay?.arrive_on || ""),
      sort: stamp(stay?.arrive_on, "00:00"),
    });
  }
  for (const move of trip?.transports ?? []) {
    const depart = String(move?.depart_at || "");
    const arrive = String(move?.arrive_at || "");
    const when = depart || arrive;
    const address = named(move?.arrive_place) || named(move?.depart_place);
    if (!when && !address) continue;
    candidates.push({
      label: named(move?.label) || address,
      address,
      time: when.slice(11, 16),
      date: when.slice(0, 10),
      sort: stamp(when.slice(0, 10), when.slice(11, 16) || "00:00"),
    });
  }
  for (const day of trip?.days ?? []) {
    for (const plan of day?.items ?? []) {
      const address = named(plan?.address) || named(plan?.place_name);
      const time = String(plan?.start_time || "").slice(0, 5);
      if (!address && !time) continue;
      candidates.push({
        label: named(plan?.title) || address,
        address,
        time,
        date: String(plan?.on_date || day?.on_date || ""),
        sort: stamp(plan?.on_date || day?.on_date, time || "23:59"),
      });
    }
  }
  const usable = candidates.filter((item) => item.sort);
  usable.sort((left, right) => left.sort.localeCompare(right.sort));
  return usable.find((item) => !now || item.sort >= now) || usable[0] || null;
}

/** A home or place response may publish only for the request that is still current. */
export function acceptListedLoad(epoch, currentEpoch, sessionActive = true) {
  return sessionActive === true && epoch === currentEpoch;
}

export function placeSearchCurrent({
  sessionActive,
  editor,
  stayId,
  currentStayId,
  query,
  currentQuery,
}) {
  return (
    sessionActive === true &&
    editor === "location" &&
    Number(stayId) === Number(currentStayId) &&
    named(currentQuery) === named(query)
  );
}
