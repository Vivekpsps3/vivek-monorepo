/** Session guards for the trip-memory read. The dates themselves come from the server. */

export function browserZone(zone) {
  const name = String(zone ?? "").trim();
  return name || "UTC";
}

/** A list response may publish only for the load that is still current. */
export function acceptMemoryLoad({ epoch, currentEpoch, sessionActive }) {
  return sessionActive === true && epoch === currentEpoch;
}

/**
 * What to do with a write that has already reached the server.
 * drop: the form moved on, or the session/epoch is gone.
 * reload: another trip's draft is open; refresh the list and leave that draft.
 * apply: this draft still matches the request, so close it and reread.
 */
export function settleMemoryWrite({
  epoch,
  currentEpoch,
  sessionActive,
  tripId,
  editingTripId,
  start,
  end,
  sentStart,
  sentEnd,
}) {
  if (sessionActive !== true || epoch !== currentEpoch) return "drop";
  if (editingTripId == null) return "apply";
  if (Number(editingTripId) !== Number(tripId)) return "reload";
  if (String(start) !== String(sentStart) || String(end) !== String(sentEnd)) return "drop";
  return "apply";
}

/** Private redate fields cleared when the session or owner is no longer current. */
export function clearMemoryDraft() {
  return { tripId: null, start: "", end: "", note: "" };
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Format a server civil date from its ISO parts so a zone cannot shift the day. */
export function civilDay(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? "").trim());
  if (!match) return "";
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  return `${MONTHS[month - 1]} ${day}, ${match[1]}`;
}

function joinNames(names) {
  const list = (Array.isArray(names) ? names : [])
    .map((name) => String(name ?? "").trim())
    .filter(Boolean);
  if (list.length === 0) return "";
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list.slice(0, -1).join(", ")}, and ${list[list.length - 1]}`;
}

function dayCount(memory) {
  const days = Number(memory?.span_days);
  if (!Number.isInteger(days) || days < 1) return "";
  return days === 1 ? "1 day" : `${days} days`;
}

/** Card labels read the server projection. They do not decide credit. */
export function memoryDates(memory) {
  const span = String(memory?.span_text ?? "").trim();
  const days = dayCount(memory);
  if (!span) return days;
  if (!days) return span;
  return `${span} · ${days}`;
}

export function memoryPlace(memory) {
  return joinNames(memory?.destinations) || "No saved city";
}

export function memoryCredit(memory) {
  const credit = civilDay(memory?.credit_date);
  if (memory?.credit_date) return credit || "No credit";
  if (memory?.status === "planning") return "No credit · planned";
  const status = memory?.status;
  if (status !== "booked" && status !== "done") return "No credit";
  if (!memory?.logged_on) return "No credit · no logged time";
  if (String(memory.logged_on) > String(memory.span_end ?? "")) return "No credit · logged late";
  return "No credit";
}

export function memoryLoggedDay(memory) {
  if (memoryCredit(memory) !== "No credit · logged late") return "";
  const text = String(memory?.logged_text ?? "");
  const match = /^Logged on (.+)\.$/.exec(text);
  if (match) return match[1];
  return text.startsWith("Logged on ") ? text : "";
}

export function memoryYears(memories) {
  const years = new Set();
  for (const memory of memories ?? []) {
    const start = Number(String(memory?.span_start ?? "").slice(0, 4));
    const end = Number(String(memory?.span_end ?? "").slice(0, 4));
    if (Number.isInteger(start) && start > 0) years.add(start);
    if (Number.isInteger(end) && end > 0) years.add(end);
  }
  return [...years].sort((left, right) => left - right);
}

export function memoriesInYear(memories, year) {
  const wanted = Number(year);
  if (!Number.isInteger(wanted)) return [...(memories ?? [])];
  return (memories ?? []).filter((memory) => {
    const start = Number(String(memory?.span_start ?? "").slice(0, 4));
    const end = Number(String(memory?.span_end ?? "").slice(0, 4));
    return start <= wanted && wanted <= end;
  });
}

export function repeatPlaces(memories) {
  const counts = new Map();
  for (const memory of memories ?? []) {
    for (const name of memory?.destinations ?? []) {
      const label = String(name ?? "").trim();
      if (!label) continue;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .map(([label, count]) => ({ label, count }));
}

export function memoryOverlapNames(memory) {
  const titles = (Array.isArray(memory?.overlaps) ? memory.overlaps : []).map((item) =>
    String(item?.title ?? "").trim(),
  );
  return joinNames(titles);
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Pixels Day for a saved civil date. The href keeps the ISO day; labels do not. */
export function pixelsDayHref(iso) {
  const day = String(iso ?? "").trim();
  if (!ISO_DAY.test(day) || !civilDay(day)) return "";
  return `/pixels/day?date=${day}`;
}

/** Saved span start, plus the end when the visit lasted more than one day. */
export function memoryVisitDays(memory) {
  const start = String(memory?.span_start ?? "").trim();
  const end = String(memory?.span_end ?? "").trim();
  const days = [];
  if (ISO_DAY.test(start) && civilDay(start)) {
    days.push({ iso: start, label: civilDay(start), href: pixelsDayHref(start) });
  }
  if (ISO_DAY.test(end) && civilDay(end) && end !== start) {
    days.push({ iso: end, label: civilDay(end), href: pixelsDayHref(end) });
  }
  return days;
}

/** Keep at most two visit ids. A third choice replaces the older one. */
export function toggleCompareIds(selected, tripId) {
  const id = Number(tripId);
  const current = (Array.isArray(selected) ? selected : [])
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value));
  if (!Number.isInteger(id)) return current;
  if (current.includes(id)) return current.filter((value) => value !== id);
  if (current.length < 2) return [...current, id];
  return [current[1], id];
}

/** Two saved visits, in the order they were chosen. */
export function compareVisits(memories, selected) {
  const ids = (Array.isArray(selected) ? selected : []).map((value) => Number(value));
  if (ids.length !== 2 || ids[0] === ids[1]) return null;
  const left = (memories ?? []).find((item) => Number(item?.trip_id) === ids[0]);
  const right = (memories ?? []).find((item) => Number(item?.trip_id) === ids[1]);
  if (!left || !right) return null;
  return { left, right };
}

/** Return postcard from saved trip facts. A missing city stays missing. */
export function returnPostcard(memory) {
  const title = String(memory?.title ?? "").trim();
  if (!title) return null;
  return {
    title,
    dates: memoryDates(memory),
    place: memoryPlace(memory),
    credit: memoryCredit(memory),
    days: memoryVisitDays(memory),
  };
}
