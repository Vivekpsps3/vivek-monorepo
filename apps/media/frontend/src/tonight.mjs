import { unfinishedStatus } from "./artwork.mjs";

const RUNTIME_KEYS = ["runtime_minutes", "duration_minutes", "runtime"];

/** A recorded runtime in minutes. Missing or non-numeric values stay unknown. */
export function recordedRuntimeMinutes(item) {
  if (!item || typeof item !== "object") return null;
  for (const key of RUNTIME_KEYS) {
    const value = item[key];
    if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  }
  return null;
}

export function runtimeLabel(item) {
  const minutes = recordedRuntimeMinutes(item);
  if (minutes == null) return "runtime unknown";
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

/**
 * Unfinished saved works split by recorded runtime.
 * Available time narrows only works whose duration is known.
 */
export function tonightBuckets(items, availableMinutes) {
  const unfinished = (items ?? []).filter((item) => unfinishedStatus(item?.status));
  const known = [];
  const unknown = [];
  const limit =
    typeof availableMinutes === "number" && Number.isFinite(availableMinutes) && availableMinutes > 0
      ? availableMinutes
      : null;
  for (const item of unfinished) {
    const minutes = recordedRuntimeMinutes(item);
    if (minutes == null) unknown.push(item);
    else if (limit == null || minutes <= limit) known.push(item);
  }
  return { known, unknown, unfinished };
}

/** Keep the first saved card for each library id. */
export function mergeLibraryItems(pages) {
  const seen = new Set();
  const items = [];
  for (const page of pages ?? []) {
    for (const item of page?.items ?? []) {
      if (item?.id == null || seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
  }
  return items;
}
